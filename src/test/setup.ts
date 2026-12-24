import { vi } from "vitest";

/** Stands in for Web Audio, which jsdom doesn't have. Every call works and makes no sound. */
class SilentAudio {
  state = "running";
  currentTime = 0;
  destination = {};
  createOscillator() {
    return { connect: vi.fn(), start: vi.fn(), stop: vi.fn(), frequency: { setValueAtTime: vi.fn() } };
  }
  createGain() {
    return {
      connect: vi.fn(),
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    };
  }
}

vi.stubGlobal("AudioContext", SilentAudio);
