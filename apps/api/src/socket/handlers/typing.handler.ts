import type { Socket } from "socket.io";
import { TypingPayloadSchema } from "@stalk-talk/types";

const broadcastTyping = (socket: Socket, payload: unknown, isTyping: boolean) => {
  const result = TypingPayloadSchema.safeParse(payload);
  if (!result.success || !socket.rooms.has(result.data.roomId)) return;
  socket.broadcast.to(result.data.roomId).emit("typing:update", {
    roomId: result.data.roomId,
    userId: socket.userId,
    isTyping,
  });
};

export const makeTypingHandlers = () => ({
  onTypingStart: (socket: Socket, payload: unknown) => broadcastTyping(socket, payload, true),
  onTypingStop: (socket: Socket, payload: unknown) => broadcastTyping(socket, payload, false),
});
