import { watch } from "vue";
import type { HeadsetIntent } from "../core/headsetProtocol";
import { startBroadcast, type Broadcast, type BroadcastPreset } from "./broadcast";
import { presetByName } from "./engine";
import { settings } from "./settingsStore";

export interface RunningAudio {
  context: AudioContext;
  source: AudioNode;
}

export interface HeadsetBroadcastOptions {
  /** The audio graph while the visualizer is running, otherwise null. */
  runningAudio(): RunningAudio | null;
  /** The preset showing now, sent whenever the relay (re)connects. */
  currentPresetName(): string | undefined;
  onIntent(intent: HeadsetIntent): void;
}

export interface HeadsetBroadcast {
  /** Call when the visualizer starts; broadcasts only if the setting is on. */
  start(audio: RunningAudio): void;
  /** Call when the visualizer stops. */
  stop(): void;
  presetLoaded(name: string, blendSeconds: number): void;
  /** Call on every track change, whatever the plugin itself does about it. */
  trackChanged(): void;
}

function broadcastPreset(name: string | undefined): BroadcastPreset | null {
  const preset = name ? presetByName(name) : undefined;
  return name && preset ? { name, preset } : null;
}

/**
 * Owns the "Broadcast to headset" setting: the broadcast runs only while the setting is on
 * and the visualizer is running, so every call here is a no-op otherwise.
 */
export function createHeadsetBroadcast(options: HeadsetBroadcastOptions): HeadsetBroadcast {
  let broadcast: Broadcast | null = null;

  function open({ context, source }: RunningAudio) {
    broadcast = startBroadcast(context, source, {
      currentPreset: () => broadcastPreset(options.currentPresetName()),
      onIntent: options.onIntent,
    });
  }

  function stop() {
    broadcast?.dispose();
    broadcast = null;
  }

  // The setting takes effect straight away when the visualizer is already running.
  watch(
    () => settings.broadcastToHeadset,
    (enabled) => {
      const audio = options.runningAudio();
      if (!audio) return;
      if (enabled && !broadcast) open(audio);
      else if (!enabled) stop();
    },
  );

  return {
    start(audio) {
      if (settings.broadcastToHeadset) open(audio);
    },
    stop,
    presetLoaded(name, blendSeconds) {
      const loaded = broadcastPreset(name);
      if (loaded) broadcast?.preset(loaded, blendSeconds);
    },
    trackChanged() {
      broadcast?.track();
    },
  };
}
