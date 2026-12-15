import { describe, it, expect, vi } from "vitest";
import { createShutdown } from "../shutdown.js";

describe("createShutdown", () => {
  it("runs every step in order", async () => {
    const calls: string[] = [];
    const shutdown = createShutdown([
      async () => calls.push("sockets"),
      async () => calls.push("http"),
      async () => calls.push("db"),
    ]);
    await shutdown();
    expect(calls).toEqual(["sockets", "http", "db"]);
  });

  it("keeps closing the remaining resources when one step fails", async () => {
    const last = vi.fn();
    const shutdown = createShutdown([
      async () => {
        throw new Error("redis already closed");
      },
      last,
    ]);
    await expect(shutdown()).resolves.toBeUndefined();
    expect(last).toHaveBeenCalled();
  });

  it("only shuts down once when signalled repeatedly", async () => {
    const step = vi.fn();
    const shutdown = createShutdown([step]);
    await Promise.all([shutdown(), shutdown()]);
    await shutdown();
    expect(step).toHaveBeenCalledTimes(1);
  });
});
