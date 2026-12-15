import type { Redis } from "ioredis";

export const PRESENCE_TTL_MS = 45_000;
export const PRESENCE_HEARTBEAT_MS = 15_000;

type ConnectionPresence = {
  redis: Redis;
  roomId: string;
  userId: string;
  connectionId: string;
  now?: number;
};

type RoomPresenceQuery = { redis: Redis; roomId: string; now?: number };

const roomKey = (roomId: string) => `presence:${roomId}`;
const member = (userId: string, connectionId: string) => `${userId}:${connectionId}`;
const userIdOf = (entry: string) => entry.slice(0, entry.indexOf(":"));

export const markOnline = async ({ redis, roomId, userId, connectionId, now = Date.now() }: ConnectionPresence) => {
  await redis
    .multi()
    .zadd(roomKey(roomId), now, member(userId, connectionId))
    .pexpire(roomKey(roomId), 2 * PRESENCE_TTL_MS)
    .exec();
};

export const markOffline = async ({ redis, roomId, userId, connectionId }: ConnectionPresence) => {
  await redis.zrem(roomKey(roomId), member(userId, connectionId));
};

export const getOnlineUserIds = async ({ redis, roomId, now = Date.now() }: RoomPresenceQuery) => {
  await redis.zremrangebyscore(roomKey(roomId), "-inf", `(${now - PRESENCE_TTL_MS}`);
  const entries = await redis.zrange(roomKey(roomId), 0, -1);
  return [...new Set(entries.map(userIdOf))];
};
