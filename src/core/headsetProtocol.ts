/**
 * The source side of the Butterchurn Dome wire format. The relay and the headset page live
 * in the butterchurn-dome repository (src/protocol/protocol.ts); keep PROTOCOL_VERSION and
 * the frame layout in step with it.
 */
export const PROTOCOL_VERSION = 1;
export const DEFAULT_PORT = 7333;

/** Butterchurn's analyser window: samples per channel in one audio frame. */
export const SAMPLE_COUNT = 1024;
const AUDIO_TAG = 1;
export const AUDIO_FRAME_BYTES = 1 + SAMPLE_COUNT * 3;

/** The relay listens on loopback only. */
export function sourceUrl(port = DEFAULT_PORT): string {
  return `ws://127.0.0.1:${port}/ws/source?v=${PROTOCOL_VERSION}`;
}

/** One frame of unsigned 8-bit time-domain samples: a tag byte, then mono, left and right. */
export function encodeAudioFrame(mono: Uint8Array, left: Uint8Array, right: Uint8Array, out: Uint8Array): Uint8Array {
  out[0] = AUDIO_TAG;
  out.set(mono, 1);
  out.set(left, 1 + SAMPLE_COUNT);
  out.set(right, 1 + SAMPLE_COUNT * 2);
  return out;
}

/** What a headset may ask of the cycler. */
export type HeadsetIntent = "random" | "prev";

const HEADSET_INTENTS: readonly string[] = ["random", "prev"];

export function parseIntent(text: string): HeadsetIntent | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== "object" || raw === null) return null;
  const { type, intent } = raw as { type?: unknown; intent?: unknown };
  if (type !== "intent" || typeof intent !== "string") return null;
  return HEADSET_INTENTS.includes(intent) ? (intent as HeadsetIntent) : null;
}

/** Sends the whole preset, so the headset needs no preset pack of its own. */
export function presetMessage(name: string, blend: number, preset: object): string {
  return JSON.stringify({ type: "preset", name, blend, preset });
}

/**
 * The playing track changed. Deliberately bare: the headset only needs the moment, and
 * decides for itself what to do with it.
 */
export function trackMessage(): string {
  return JSON.stringify({ type: "track" });
}
