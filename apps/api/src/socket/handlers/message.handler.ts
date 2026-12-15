import type { Server, Socket } from "socket.io";
import type { PrismaClient } from "@prisma/client";
import {
  MessageSendPayloadSchema,
  MessageEditPayloadSchema,
  MessageDeletePayloadSchema,
} from "@stalk-talk/types";
import { saveMessage, editMessage, softDeleteMessage } from "../../services/chat.service.js";
import { parsePayload, requireJoined } from "../guards.js";

const INVALID_MESSAGE = { code: "INVALID_MESSAGE", message: "Message text must be 1-2000 characters" };

export const makeMessageHandler = (io: Server, prisma: PrismaClient) => {
  const onSend = async (socket: Socket, payload: unknown) => {
    const data = parsePayload({ socket, schema: MessageSendPayloadSchema, payload, error: INVALID_MESSAGE });
    if (!data || !requireJoined(socket, data.roomId)) return;
    try {
      const message = await saveMessage(prisma, { userId: socket.userId!, roomId: data.roomId, text: data.text });
      io.to(data.roomId).emit("message:new", message);
    } catch {
      socket.emit("error", { code: "SEND_FAILED", message: "Message could not be sent" });
    }
  };

  const onEdit = async (socket: Socket, payload: unknown) => {
    const data = parsePayload({ socket, schema: MessageEditPayloadSchema, payload, error: INVALID_MESSAGE });
    if (!data) return;
    try {
      const message = await editMessage(prisma, { messageId: data.messageId, userId: socket.userId!, text: data.text });
      io.to(message.roomId).emit("message:edited", message);
    } catch {
      socket.emit("error", { code: "NOT_AUTHORIZED", message: "You can only edit your own messages" });
    }
  };

  const onDelete = async (socket: Socket, payload: unknown) => {
    const data = parsePayload({ socket, schema: MessageDeletePayloadSchema, payload });
    if (!data) return;
    try {
      const message = await softDeleteMessage(prisma, { messageId: data.messageId, userId: socket.userId! });
      io.to(message.roomId).emit("message:deleted", { messageId: message.id, roomId: message.roomId });
    } catch {
      socket.emit("error", { code: "NOT_AUTHORIZED", message: "You can only delete your own messages" });
    }
  };

  return { onSend, onEdit, onDelete };
};
