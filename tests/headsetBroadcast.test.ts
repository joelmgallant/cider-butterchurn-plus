import { effectScope, nextTick, type EffectScope } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The engine pulls in Butterchurn and the preset pack, and the real broadcast needs a socket.
vi.mock("../src/runtime/engine", () => ({ presetByName: () => ({}) }));
vi.mock("../src/runtime/broadcast", () => ({ startBroadcast: vi.fn() }));

import { startBroadcast, type Broadcast } from "../src/runtime/broadcast";
import { createHeadsetBroadcast, type RunningAudio } from "../src/runtime/headsetBroadcast";
import { settings } from "../src/runtime/settingsStore";

// The settings store persists every change; give it somewhere quiet to write.
vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });

const audio = {} as RunningAudio;
const handle = { preset: vi.fn(), track: vi.fn(), dispose: vi.fn() } satisfies Broadcast;
let running: boolean;
let scope: EffectScope;

// The plugin creates one of these for its lifetime; a scope lets each test drop its watcher.
function create() {
  return scope.run(() =>
    createHeadsetBroadcast({
      runningAudio: () => (running ? audio : null),
      currentPresetName: () => undefined,
      onIntent: () => {},
    }),
  )!;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(startBroadcast).mockReturnValue(handle);
  settings.broadcastToHeadset = false;
  running = true;
  scope = effectScope();
});

afterEach(() => {
  scope.stop();
});

describe("trackChanged", () => {
  it("reaches the relay while broadcasting", () => {
    settings.broadcastToHeadset = true;
    const headset = create();
    headset.start(audio);
    headset.trackChanged();
    expect(handle.track).toHaveBeenCalledTimes(1);
  });

  it("sends nothing when broadcasting is off", () => {
    const headset = create();
    headset.start(audio);
    headset.trackChanged();
    expect(startBroadcast).not.toHaveBeenCalled();
    expect(handle.track).not.toHaveBeenCalled();
  });

  it("sends nothing once the visualizer has stopped", () => {
    settings.broadcastToHeadset = true;
    const headset = create();
    headset.start(audio);
    headset.stop();
    headset.trackChanged();
    expect(handle.dispose).toHaveBeenCalledTimes(1);
    expect(handle.track).not.toHaveBeenCalled();
  });
});

describe("the setting", () => {
  it("starts and stops the broadcast straight away while the visualizer runs", async () => {
    const headset = create();
    headset.start(audio);
    settings.broadcastToHeadset = true;
    await nextTick();
    headset.trackChanged();
    expect(handle.track).toHaveBeenCalledTimes(1);
    settings.broadcastToHeadset = false;
    await nextTick();
    headset.trackChanged();
    expect(handle.dispose).toHaveBeenCalledTimes(1);
    expect(handle.track).toHaveBeenCalledTimes(1);
  });

  it("does not start a broadcast while the visualizer is stopped", async () => {
    running = false;
    create();
    settings.broadcastToHeadset = true;
    await nextTick();
    expect(startBroadcast).not.toHaveBeenCalled();
  });
});
