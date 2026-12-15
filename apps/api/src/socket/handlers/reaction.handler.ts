import type { Server, Socket } from "socket.io";
import type { PrismaClient } from "@prisma/client";
import { ReactionPayloadSchema } from "@stalk-talk/types";
import { toggleReaction } from "../../services/reaction.service.js";
import { parsePayload, requireJoined } from "../guards.js";

const MESSAGE_NOT_FOUND = { code: "MESSAGE_NOT_FOUND", message: "Message not found" };

export const makeReactionHandler = (io: Server, prisma: PrismaClient) => {
  const onToggle = async (socket: Socket, payload: unknown) => {
    const data = parsePayload({ socket, schema: ReactionPayloadSchema, payload });
    if (!data) return;
    try {
      const target = await prisma.message.findUnique({ where: { id: data.messageId }, select: { roomId: true } });
      if (!target) {
        socket.emit("error", MESSAGE_NOT_FOUND);
        return;
      }
      if (!requireJoined(socket, target.roomId)) return;
      const { roomId, reactions } = await toggleReaction(prisma, { ...data, userId: socket.userId! });
      io.to(roomId).emit("reaction:updated", { messageId: data.messageId, roomId, reactions });
    } catch {
      socket.emit("error", MESSAGE_NOT_FOUND);
    }
  };

  return { onToggle };
};
