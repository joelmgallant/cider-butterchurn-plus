import { describe, expect, it } from "vitest";
import {
  AUDIO_FRAME_BYTES,
  SAMPLE_COUNT,
  encodeAudioFrame,
  parseIntent,
  presetMessage,
  sourceUrl,
  trackMessage,
} from "../src/core/headsetProtocol";

function filled(value: number): Uint8Array {
  return new Uint8Array(SAMPLE_COUNT).fill(value);
}

describe("encodeAudioFrame", () => {
  it("writes the tag byte then mono, left and right", () => {
    const out = new Uint8Array(AUDIO_FRAME_BYTES);
    const bytes = encodeAudioFrame(filled(1), filled(2), filled(3), out);
    expect(bytes).toBe(out);
    expect(bytes[0]).toBe(1);
    expect(bytes[1]).toBe(1);
    expect(bytes[1 + SAMPLE_COUNT]).toBe(2);
    expect(bytes[1 + SAMPLE_COUNT * 2]).toBe(3);
    expect(bytes[AUDIO_FRAME_BYTES - 1]).toBe(3);
  });
});

describe("parseIntent", () => {
  it("reads the intents the cycler accepts from a headset", () => {
    expect(parseIntent('{"type":"intent","intent":"random"}')).toBe("random");
    expect(parseIntent('{"type":"intent","intent":"prev"}')).toBe("prev");
  });

  it("rejects everything else", () => {
    expect(parseIntent('{"type":"intent","intent":"lock"}')).toBeNull();
    expect(parseIntent('{"type":"preset"}')).toBeNull();
    expect(parseIntent("not json")).toBeNull();
    expect(parseIntent("null")).toBeNull();
  });
});

describe("presetMessage", () => {
  it("carries the whole preset", () => {
    expect(JSON.parse(presetMessage("one", 2.7, { baseVals: { zoom: 1 } }))).toEqual({
      type: "preset",
      name: "one",
      blend: 2.7,
      preset: { baseVals: { zoom: 1 } },
    });
  });
});

describe("trackMessage", () => {
  it("is exactly the bare track event, with no other fields", () => {
    expect(trackMessage()).toBe('{"type":"track"}');
  });
});

describe("sourceUrl", () => {
  it("points at the local relay with the protocol version", () => {
    expect(sourceUrl()).toBe("ws://127.0.0.1:7333/ws/source?v=1");
  });
});
