import type { Socket } from "socket.io";
import type { z } from "zod";

type ParsePayloadArgs<T> = {
  socket: Socket;
  schema: z.ZodType<T>;
  payload: unknown;
  error?: { code: string; message: string };
};

const INVALID_PAYLOAD = { code: "INVALID_PAYLOAD", message: "Invalid payload" };

export const parsePayload = <T>({ socket, schema, payload, error = INVALID_PAYLOAD }: ParsePayloadArgs<T>) => {
  const result = schema.safeParse(payload);
  if (!result.success) socket.emit("error", error);
  return result.success ? result.data : undefined;
};

export const requireJoined = (socket: Socket, roomId: string) => {
  const joined = socket.rooms.has(roomId);
  if (!joined) socket.emit("error", { code: "NOT_IN_ROOM", message: "Join the room first" });
  return joined;
};
