import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startBroadcast } from "../src/runtime/broadcast";

class FakeSocket {
  static readonly OPEN = 1;
  static latest: FakeSocket;
  readyState = 0;
  bufferedAmount = 0;
  sent: unknown[] = [];
  onopen: (() => void) | null = null;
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

function start(disconnect?: () => void) {
  const { context, source } = fakeAudio(disconnect);
  return startBroadcast(context, source, { currentPreset: () => null, onIntent: () => {} });
}

beforeEach(() => {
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

describe("dispose", () => {
  it("survives a source the host already disconnected", () => {
    const broadcast = start(() => {
      throw new Error("InvalidAccessError");
    });
    expect(() => broadcast.dispose()).not.toThrow();
  });
});
