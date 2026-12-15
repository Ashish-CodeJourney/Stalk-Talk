import { describe, it, expect } from "vitest";
import RedisMock from "ioredis-mock";
import type { Redis } from "ioredis";
import { markOnline, markOffline, getOnlineUserIds, PRESENCE_TTL_MS } from "../services/presence.service.js";

const T0 = 1_700_000_000_000;

const makeRedis = (): Redis => new RedisMock({ host: crypto.randomUUID() }) as unknown as Redis;

const entry = (redis: Redis, overrides: Partial<{ roomId: string; userId: string; connectionId: string; now: number }> = {}) => ({
  redis,
  roomId: "room-1",
  userId: "user-1",
  connectionId: "socket-a",
  now: T0,
  ...overrides,
});

describe("presence", () => {
  it("lists a user as online after they connect", async () => {
    const redis = makeRedis();
    await markOnline(entry(redis));
    expect(await getOnlineUserIds({ redis, roomId: "room-1", now: T0 })).toEqual(["user-1"]);
  });

  it("removes a user once their only connection goes offline", async () => {
    const redis = makeRedis();
    await markOnline(entry(redis));
    await markOffline(entry(redis));
    expect(await getOnlineUserIds({ redis, roomId: "room-1", now: T0 })).toEqual([]);
  });

  it("keeps a user online while another of their tabs is still connected", async () => {
    const redis = makeRedis();
    await markOnline(entry(redis, { connectionId: "socket-a" }));
    await markOnline(entry(redis, { connectionId: "socket-b" }));
    await markOffline(entry(redis, { connectionId: "socket-a" }));
    expect(await getOnlineUserIds({ redis, roomId: "room-1", now: T0 })).toEqual(["user-1"]);
  });

  it("lists each user once however many tabs they have open", async () => {
    const redis = makeRedis();
    await markOnline(entry(redis, { connectionId: "socket-a" }));
    await markOnline(entry(redis, { connectionId: "socket-b" }));
    await markOnline(entry(redis, { userId: "user-2", connectionId: "socket-c" }));
    const ids = await getOnlineUserIds({ redis, roomId: "room-1", now: T0 });
    expect([...ids].sort()).toEqual(["user-1", "user-2"]);
  });

  it("drops a connection that has not been refreshed within the TTL", async () => {
    const redis = makeRedis();
    await markOnline(entry(redis));
    expect(await getOnlineUserIds({ redis, roomId: "room-1", now: T0 + PRESENCE_TTL_MS })).toEqual(["user-1"]);
    expect(await getOnlineUserIds({ redis, roomId: "room-1", now: T0 + PRESENCE_TTL_MS + 1 })).toEqual([]);
  });

  it("keeps a connection online while it keeps being refreshed", async () => {
    const redis = makeRedis();
    await markOnline(entry(redis, { now: T0 }));
    await markOnline(entry(redis, { now: T0 + PRESENCE_TTL_MS }));
    expect(await getOnlineUserIds({ redis, roomId: "room-1", now: T0 + 2 * PRESENCE_TTL_MS })).toEqual(["user-1"]);
  });

  it("keeps rooms separate", async () => {
    const redis = makeRedis();
    await markOnline(entry(redis, { roomId: "room-1" }));
    expect(await getOnlineUserIds({ redis, roomId: "room-2", now: T0 })).toEqual([]);
  });

  it("lets the room's key expire once nobody refreshes it", async () => {
    const redis = makeRedis();
    await markOnline(entry(redis));
    const ttl = await redis.pttl("presence:room-1");
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(2 * PRESENCE_TTL_MS);
  });
});
