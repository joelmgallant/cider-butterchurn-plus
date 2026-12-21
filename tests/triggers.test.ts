import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startSongWatcher } from "../src/runtime/triggers";

let tick: () => void;

beforeEach(() => {
  vi.stubGlobal("window", {
    setInterval(onTick: () => void) {
      tick = onTick;
      return 0;
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function watch(keys: (string | null)[]) {
  const onChange = vi.fn();
  let index = 0;
  startSongWatcher(() => keys[Math.min(index++, keys.length - 1)], onChange);
  return onChange;
}

describe("startSongWatcher", () => {
  it("treats the first observation as a baseline, not a change", () => {
    const onChange = watch(["one", "one"]);
    tick();
    tick();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("reports each new track once", () => {
    const onChange = watch(["one", "two", "two", "three"]);
    tick();
    tick();
    tick();
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("reports the track that follows a gap", () => {
    const onChange = watch(["one", null, "one"]);
    tick();
    expect(onChange).not.toHaveBeenCalled();
    tick();
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
