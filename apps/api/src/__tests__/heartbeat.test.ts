import { describe, it, expect, vi, afterEach } from "vitest";
import { startHeartbeat } from "../socket/heartbeat.js";

describe("startHeartbeat", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("beats once per interval", () => {
    vi.useFakeTimers();
    const beat = vi.fn();
    startHeartbeat({ beat, intervalMs: 1000 });
    vi.advanceTimersByTime(999);
    expect(beat).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2001);
    expect(beat).toHaveBeenCalledTimes(3);
  });

  it("stops beating once stopped", () => {
    vi.useFakeTimers();
    const beat = vi.fn();
    const stop = startHeartbeat({ beat, intervalMs: 1000 });
    vi.advanceTimersByTime(1000);
    stop();
    vi.advanceTimersByTime(5000);
    expect(beat).toHaveBeenCalledTimes(1);
  });
});
