import type { Server, Socket } from "socket.io";
import type { PrismaClient } from "@prisma/client";
import type { Redis } from "ioredis";
import { RoomJoinPayloadSchema, RoomLeavePayloadSchema } from "@stalk-talk/types";
import { parsePayload } from "../guards.js";
import { markOnline, markOffline, getOnlineUserIds } from "../../services/presence.service.js";

declare module "socket.io" {
  interface Socket {
    userId?: string;
  }
}

const broadcastRoomUsers = async (io: Server, prisma: PrismaClient, redis: Redis, roomId: string) => {
  const userIds = await getOnlineUserIds({ redis, roomId });
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, username: true, avatarUrl: true },
  });
  io.to(roomId).emit("room:users", { roomId, users });
};

export const makeRoomHandlers = (io: Server, prisma: PrismaClient, redis: Redis) => {
  const onJoin = async (socket: Socket, payload: unknown) => {
    const data = parsePayload({ socket, schema: RoomJoinPayloadSchema, payload });
    if (!data) return;
    const { roomId } = data;
    try {
      const room = await prisma.room.findUnique({ where: { id: roomId } });
      if (!room) {
        socket.emit("error", { code: "ROOM_NOT_FOUND", message: "Room does not exist" });
        return;
      }
      socket.join(roomId);
      if (socket.userId) await markOnline({ redis, roomId, userId: socket.userId, connectionId: socket.id });
      await broadcastRoomUsers(io, prisma, redis, roomId);
    } catch {
      socket.emit("error", { code: "ROOM_JOIN_FAILED", message: "Could not join room" });
    }
  };

  const onLeave = async (socket: Socket, payload: unknown) => {
    const data = parsePayload({ socket, schema: RoomLeavePayloadSchema, payload });
    if (!data) return;
    const { roomId } = data;
    socket.leave(roomId);
    try {
      if (socket.userId) await markOffline({ redis, roomId, userId: socket.userId, connectionId: socket.id });
      await broadcastRoomUsers(io, prisma, redis, roomId);
    } catch {
      return;
    }
  };

  const onHeartbeat = async (socket: Socket) => {
    const userId = socket.userId;
    if (!userId) return;
    const joinedRooms = [...socket.rooms].filter((roomId) => roomId !== socket.id);
    try {
      await Promise.all(
        joinedRooms.map((roomId) => markOnline({ redis, roomId, userId, connectionId: socket.id }))
      );
    } catch {
      return;
    }
  };

  return { onJoin, onLeave, onHeartbeat };
};
