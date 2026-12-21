import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startBroadcast } from "../src/runtime/broadcast";

class FakeSocket {
  static readonly OPEN = 1;
  static latest: FakeSocket;
  readyState = 0;
  bufferedAmount = 0;
  sent: unknown[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  constructor() {
    FakeSocket.latest = this;
  }
  send(data: unknown) {
    this.sent.push(data);
  }
  close() {}
}

function fakeAudio(disconnect: () => void = () => {}) {
  const node = () => ({ connect() {}, getByteTimeDomainData() {} });
  const context = { createAnalyser: node, createChannelSplitter: node } as unknown as AudioContext;
  const source = { connect() {}, disconnect } as unknown as AudioNode;
  return { context, source };
}

const showing = { name: "one", preset: { baseVals: {} } };
const onIntent = vi.fn();

function start(disconnect?: () => void) {
  const { context, source } = fakeAudio(disconnect);
  return startBroadcast(context, source, { currentPreset: () => showing, onIntent });
}

beforeEach(() => {
  onIntent.mockClear();
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("window", { setInterval: () => 0, setTimeout: () => 0 });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("track", () => {
  it("sends the track message once the socket is open", () => {
    const broadcast = start();
    FakeSocket.latest.readyState = FakeSocket.OPEN;
    broadcast.track();
    expect(FakeSocket.latest.sent).toEqual(['{"type":"track"}']);
  });

  it("does nothing while the socket is not open", () => {
    const broadcast = start();
    broadcast.track();
    expect(FakeSocket.latest.sent).toEqual([]);
  });
});

describe("preset", () => {
  it("sends the showing preset, unblended, when the relay connects", () => {
    start();
    FakeSocket.latest.readyState = FakeSocket.OPEN;
    FakeSocket.latest.onopen!();
    expect(FakeSocket.latest.sent).toEqual([JSON.stringify({ type: "preset", name: "one", blend: 0, ...showing })]);
  });

  it("does nothing while the socket is not open", () => {
    const broadcast = start();
    broadcast.preset(showing, 2.7);
    expect(FakeSocket.latest.sent).toEqual([]);
  });
});

describe("intents", () => {
  it("passes on what a headset asks for and ignores anything else", () => {
    start();
    FakeSocket.latest.onmessage!({ data: '{"type":"intent","intent":"random"}' });
    FakeSocket.latest.onmessage!({ data: '{"type":"track"}' });
    FakeSocket.latest.onmessage!({ data: new ArrayBuffer(1) });
    expect(onIntent.mock.calls).toEqual([["random"]]);
  });
});

describe("dispose", () => {
  it("survives a source the host already disconnected", () => {
    const broadcast = start(() => {
      throw new Error("InvalidAccessError");
    });
    expect(() => broadcast.dispose()).not.toThrow();
  });
});
