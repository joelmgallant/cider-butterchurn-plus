import {
  AUDIO_FRAME_BYTES,
  SAMPLE_COUNT,
  encodeAudioFrame,
  parseIntent,
  presetMessage,
  sourceUrl,
  trackMessage,
  type HeadsetIntent,
} from "../core/headsetProtocol";

const FRAME_MS = 1000 / 60;
const RETRY_MS = 3_000;
/** A socket further behind than this skips audio frames instead of queueing them. */
const MAX_BUFFERED_BYTES = 256 * 1024;

export interface BroadcastPreset {
  name: string;
  preset: object;
}

export interface BroadcastOptions {
  /** The preset showing now, sent whenever the relay (re)connects. */
  currentPreset(): BroadcastPreset | null;
  onIntent(intent: HeadsetIntent): void;
}

export interface Broadcast {
  /** Tell the headset the visualizer loaded a preset. */
  preset(preset: BroadcastPreset, blendSeconds: number): void;
  /** Tell the headset the playing track changed. */
  track(): void;
  dispose(): void;
}

function createAnalyser(context: AudioContext): AnalyserNode {
  const analyser = context.createAnalyser();
  analyser.fftSize = SAMPLE_COUNT;
  analyser.smoothingTimeConstant = 0;
  return analyser;
}

/**
 * Feeds a Butterchurn Dome relay on this Mac: the same three time-domain windows Butterchurn
 * samples for itself, about 60 times a second, plus every preset load and track change.
 * Reconnects for as long as it runs, so the relay can start after Cider.
 */
export function startBroadcast(context: AudioContext, source: AudioNode, options: BroadcastOptions): Broadcast {
  const mono = createAnalyser(context);
  const left = createAnalyser(context);
  const right = createAnalyser(context);
  const splitter = context.createChannelSplitter(2);
  source.connect(mono);
  source.connect(splitter);
  splitter.connect(left, 0);
  splitter.connect(right, 1);

  const monoSamples = new Uint8Array(SAMPLE_COUNT);
  const leftSamples = new Uint8Array(SAMPLE_COUNT);
  const rightSamples = new Uint8Array(SAMPLE_COUNT);
  const frame = new Uint8Array(AUDIO_FRAME_BYTES);

  let socket: WebSocket | null = null;
  let retryTimer = 0;
  let disposed = false;

  function isOpen(): boolean {
    return socket?.readyState === WebSocket.OPEN;
  }

  function sendPreset({ name, preset }: BroadcastPreset, blendSeconds: number) {
    if (isOpen()) socket!.send(presetMessage(name, blendSeconds, preset));
  }

  // Like a preset, a track change that happens while the relay is away is dropped, not queued:
  // it marks a moment, and a late one would change the headset's scene mid-song.
  function sendTrack() {
    if (isOpen()) socket!.send(trackMessage());
  }

  function connect() {
    const opened = new WebSocket(sourceUrl());
    socket = opened;
    opened.onopen = () => {
      const current = options.currentPreset();
      if (current) sendPreset(current, 0);
    };
    opened.onmessage = (event) => {
      if (typeof event.data !== "string") return;
      const intent = parseIntent(event.data);
      if (intent) options.onIntent(intent);
    };
    opened.onclose = () => {
      if (!disposed) retryTimer = window.setTimeout(connect, RETRY_MS);
    };
  }
  connect();

  const frameTimer = window.setInterval(() => {
    if (!isOpen() || socket!.bufferedAmount > MAX_BUFFERED_BYTES) return;
    mono.getByteTimeDomainData(monoSamples);
    left.getByteTimeDomainData(leftSamples);
    right.getByteTimeDomainData(rightSamples);
    socket!.send(encodeAudioFrame(monoSamples, leftSamples, rightSamples, frame));
  }, FRAME_MS);

  return {
    preset: sendPreset,
    track: sendTrack,
    dispose() {
      disposed = true;
      clearInterval(frameTimer);
      clearTimeout(retryTimer);
      socket?.close();
      try {
        source.disconnect(mono);
        source.disconnect(splitter);
      } catch {
        // already disconnected: Cider may rebuild its audio chain under us, and a throw here
        // would stop the visualizer from shutting down
      }
    },
  };
}
