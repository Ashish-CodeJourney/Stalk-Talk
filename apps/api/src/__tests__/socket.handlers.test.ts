import { describe, it, expect, vi } from "vitest";
import { makeRoomHandlers } from "../socket/handlers/room.handler.js";
import { makeMessageHandler } from "../socket/handlers/message.handler.js";
import { makeTypingHandlers } from "../socket/handlers/typing.handler.js";
import type { PrismaClient } from "@prisma/client";
import type { Redis } from "ioredis";

const makeSocket = (userId = "user-1", joinedRooms: string[] = ["room-1"]) => {
  const toMock = { emit: vi.fn() };
  const broadcastToMock = { emit: vi.fn() };
  return {
    id: "socket-1",
    userId,
    rooms: new Set(["socket-1", ...joinedRooms]),
    join: vi.fn(),
    leave: vi.fn(),
    emit: vi.fn(),
    to: vi.fn().mockReturnValue(toMock),
    broadcast: { to: vi.fn().mockReturnValue(broadcastToMock) },
    _toMock: toMock,
    _broadcastToMock: broadcastToMock,
  };
};

const makeIo = () => {
  const toMock = { emit: vi.fn() };
  return { to: vi.fn().mockReturnValue(toMock), _toMock: toMock };
};

const mockMessage = {
  id: "msg-1",
  text: "hello",
  userId: "user-1",
  roomId: "room-1",
  createdAt: new Date(),
  user: { id: "user-1", username: "alice", avatarUrl: null },
};

const makePrisma = () =>
  ({
    message: {
      create: vi.fn().mockResolvedValue(mockMessage),
      findUnique: vi.fn().mockResolvedValue(mockMessage),
      update: vi.fn().mockResolvedValue({ ...mockMessage, text: "edited", editedAt: new Date() }),
    },
    room: { findUnique: vi.fn().mockResolvedValue({ id: "room-1", name: "general" }) },
    user: {
      findMany: vi.fn().mockResolvedValue([
        { id: "user-1", username: "alice", avatarUrl: null },
      ]),
    },
  }) as unknown as PrismaClient;

const makeRedis = () =>
  ({
    set: vi.fn().mockResolvedValue("OK"),
    del: vi.fn().mockResolvedValue(1),
    keys: vi.fn().mockResolvedValue(["presence:room-1:user-1"]),
  }) as unknown as Redis;

describe("room.handler — onJoin", () => {
  it("calls socket.join with the roomId", async () => {
    const socket = makeSocket();
    const io = makeIo();
    const { onJoin } = makeRoomHandlers(io as never, makePrisma(), makeRedis());
    await onJoin(socket as never, { roomId: "room-1" });
    expect(socket.join).toHaveBeenCalledWith("room-1");
  });

  it("emits room:users to the room after join", async () => {
    const socket = makeSocket();
    const io = makeIo();
    const { onJoin } = makeRoomHandlers(io as never, makePrisma(), makeRedis());
    await onJoin(socket as never, { roomId: "room-1" });
    expect(io.to).toHaveBeenCalledWith("room-1");
    expect(io._toMock.emit).toHaveBeenCalledWith(
      "room:users",
      expect.objectContaining({ roomId: "room-1" })
    );
  });

  it("emits room:users with full user objects, not raw IDs", async () => {
    const socket = makeSocket();
    const io = makeIo();
    const { onJoin } = makeRoomHandlers(io as never, makePrisma(), makeRedis());
    await onJoin(socket as never, { roomId: "room-1" });
    expect(io._toMock.emit).toHaveBeenCalledWith(
      "room:users",
      { roomId: "room-1", users: [{ id: "user-1", username: "alice", avatarUrl: null }] }
    );
  });

  it("emits an error event if room does not exist", async () => {
    const socket = makeSocket();
    const io = makeIo();
    const prisma = makePrisma();
    (prisma.room.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const { onJoin } = makeRoomHandlers(io as never, prisma, makeRedis());
    await onJoin(socket as never, { roomId: "nonexistent" });
    expect(socket.emit).toHaveBeenCalledWith("error", expect.objectContaining({ code: "ROOM_NOT_FOUND" }));
  });
});

describe("room.handler — payload validation", () => {
  it.each([undefined, null, "room-1", {}, { roomId: 42 }, { roomId: "" }])(
    "onJoin rejects malformed payload %j without touching the database",
    async (payload) => {
      const socket = makeSocket();
      const prisma = makePrisma();
      const { onJoin } = makeRoomHandlers(makeIo() as never, prisma, makeRedis());
      await onJoin(socket as never, payload);
      expect(socket.emit).toHaveBeenCalledWith("error", expect.objectContaining({ code: "INVALID_PAYLOAD" }));
      expect(socket.join).not.toHaveBeenCalled();
      expect(prisma.room.findUnique).not.toHaveBeenCalled();
    }
  );

  it("onLeave rejects a malformed payload", async () => {
    const socket = makeSocket();
    const { onLeave } = makeRoomHandlers(makeIo() as never, makePrisma(), makeRedis());
    await onLeave(socket as never, { roomId: 42 });
    expect(socket.emit).toHaveBeenCalledWith("error", expect.objectContaining({ code: "INVALID_PAYLOAD" }));
    expect(socket.leave).not.toHaveBeenCalled();
  });
});

describe("room.handler — failures", () => {
  it("onJoin emits an error instead of rejecting when presence storage fails", async () => {
    const socket = makeSocket();
    const redis = makeRedis();
    (redis.set as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("redis down"));
    const { onJoin } = makeRoomHandlers(makeIo() as never, makePrisma(), redis);
    await expect(onJoin(socket as never, { roomId: "room-1" })).resolves.toBeUndefined();
    expect(socket.emit).toHaveBeenCalledWith("error", expect.objectContaining({ code: "ROOM_JOIN_FAILED" }));
  });

  it("onLeave resolves even when presence storage fails", async () => {
    const socket = makeSocket();
    const redis = makeRedis();
    (redis.del as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("redis down"));
    const { onLeave } = makeRoomHandlers(makeIo() as never, makePrisma(), redis);
    await expect(onLeave(socket as never, { roomId: "room-1" })).resolves.toBeUndefined();
    expect(socket.leave).toHaveBeenCalledWith("room-1");
  });
});

describe("room.handler — onLeave", () => {
  it("calls socket.leave with the roomId", async () => {
    const socket = makeSocket();
    const io = makeIo();
    const { onLeave } = makeRoomHandlers(io as never, makePrisma(), makeRedis());
    await onLeave(socket as never, { roomId: "room-1" });
    expect(socket.leave).toHaveBeenCalledWith("room-1");
  });

  it("emits updated room:users after leave", async () => {
    const socket = makeSocket();
    const io = makeIo();
    const { onLeave } = makeRoomHandlers(io as never, makePrisma(), makeRedis());
    await onLeave(socket as never, { roomId: "room-1" });
    expect(io._toMock.emit).toHaveBeenCalledWith(
      "room:users",
      expect.objectContaining({ roomId: "room-1" })
    );
  });
});

describe("message.handler — onSend", () => {
  it("saves the message and emits message:new to the room", async () => {
    const socket = makeSocket();
    const io = makeIo();
    const { onSend } = makeMessageHandler(io as never, makePrisma());
    await onSend(socket as never, { roomId: "room-1", text: "hello" });
    expect(io.to).toHaveBeenCalledWith("room-1");
    expect(io._toMock.emit).toHaveBeenCalledWith("message:new", expect.objectContaining({ text: "hello" }));
  });

  it("emits an error if text is empty", async () => {
    const socket = makeSocket();
    const io = makeIo();
    const { onSend } = makeMessageHandler(io as never, makePrisma());
    await onSend(socket as never, { roomId: "room-1", text: "" });
    expect(socket.emit).toHaveBeenCalledWith("error", expect.objectContaining({ code: "INVALID_MESSAGE" }));
  });
});

describe("message.handler — onSend authorization and validation", () => {
  it("rejects sending to a room the socket has not joined", async () => {
    const socket = makeSocket("user-1", []);
    const io = makeIo();
    const prisma = makePrisma();
    const { onSend } = makeMessageHandler(io as never, prisma);
    await onSend(socket as never, { roomId: "room-1", text: "hello" });
    expect(socket.emit).toHaveBeenCalledWith("error", expect.objectContaining({ code: "NOT_IN_ROOM" }));
    expect(prisma.message.create).not.toHaveBeenCalled();
    expect(io.to).not.toHaveBeenCalled();
  });

  it.each([undefined, { roomId: "room-1" }, { roomId: "room-1", text: 42 }, { roomId: "room-1", text: "   " }, { roomId: "room-1", text: "x".repeat(2001) }])(
    "rejects malformed payload #%# without saving",
    async (payload) => {
      const socket = makeSocket();
      const prisma = makePrisma();
      const { onSend } = makeMessageHandler(makeIo() as never, prisma);
      await onSend(socket as never, payload);
      expect(socket.emit).toHaveBeenCalledWith("error", expect.objectContaining({ code: "INVALID_MESSAGE" }));
      expect(prisma.message.create).not.toHaveBeenCalled();
    }
  );

  it("saves trimmed text", async () => {
    const prisma = makePrisma();
    const { onSend } = makeMessageHandler(makeIo() as never, prisma);
    await onSend(makeSocket() as never, { roomId: "room-1", text: "  hello  " });
    expect(prisma.message.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: { userId: "user-1", roomId: "room-1", text: "hello" } })
    );
  });

  it("emits an error instead of rejecting when saving fails", async () => {
    const socket = makeSocket();
    const prisma = makePrisma();
    (prisma.message.create as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("db down"));
    const { onSend } = makeMessageHandler(makeIo() as never, prisma);
    await expect(onSend(socket as never, { roomId: "room-1", text: "hello" })).resolves.toBeUndefined();
    expect(socket.emit).toHaveBeenCalledWith("error", expect.objectContaining({ code: "SEND_FAILED" }));
  });
});

describe("message.handler — onEdit/onDelete validation", () => {
  it("onEdit rejects a non-string text without touching the database", async () => {
    const socket = makeSocket();
    const prisma = makePrisma();
    const { onEdit } = makeMessageHandler(makeIo() as never, prisma);
    await onEdit(socket as never, { messageId: "msg-1", text: 42 });
    expect(socket.emit).toHaveBeenCalledWith("error", expect.objectContaining({ code: "INVALID_MESSAGE" }));
    expect(prisma.message.findUnique).not.toHaveBeenCalled();
  });

  it("onDelete rejects a malformed payload without touching the database", async () => {
    const socket = makeSocket();
    const prisma = makePrisma();
    const { onDelete } = makeMessageHandler(makeIo() as never, prisma);
    await onDelete(socket as never, { messageId: 42 });
    expect(socket.emit).toHaveBeenCalledWith("error", expect.objectContaining({ code: "INVALID_PAYLOAD" }));
    expect(prisma.message.findUnique).not.toHaveBeenCalled();
  });
});

describe("message.handler — onEdit", () => {
  it("edits the message and emits message:edited to the room", async () => {
    const socket = makeSocket();
    const io = makeIo();
    const prisma = makePrisma();
    const { onEdit } = makeMessageHandler(io as never, prisma);
    await onEdit(socket as never, { messageId: "msg-1", text: "edited" });
    expect(io.to).toHaveBeenCalledWith("room-1");
    expect(io._toMock.emit).toHaveBeenCalledWith("message:edited", expect.objectContaining({ text: "edited" }));
  });

  it("emits an error when the requester is not the author", async () => {
    const socket = makeSocket("user-2");
    const io = makeIo();
    const { onEdit } = makeMessageHandler(io as never, makePrisma());
    await onEdit(socket as never, { messageId: "msg-1", text: "edited" });
    expect(socket.emit).toHaveBeenCalledWith("error", expect.objectContaining({ code: "NOT_AUTHORIZED" }));
  });
});

describe("message.handler — onDelete", () => {
  it("soft-deletes the message and emits message:deleted to the room", async () => {
    const socket = makeSocket();
    const io = makeIo();
    const prisma = makePrisma();
    const { onDelete } = makeMessageHandler(io as never, prisma);
    await onDelete(socket as never, { messageId: "msg-1" });
    expect(io.to).toHaveBeenCalledWith("room-1");
    expect(io._toMock.emit).toHaveBeenCalledWith("message:deleted", { messageId: "msg-1", roomId: "room-1" });
  });

  it("emits an error when the requester is not the author", async () => {
    const socket = makeSocket("user-2");
    const io = makeIo();
    const { onDelete } = makeMessageHandler(io as never, makePrisma());
    await onDelete(socket as never, { messageId: "msg-1" });
    expect(socket.emit).toHaveBeenCalledWith("error", expect.objectContaining({ code: "NOT_AUTHORIZED" }));
  });
});

describe("typing.handler", () => {
  it("onTypingStart broadcasts typing:update with isTyping true to the room", () => {
    const socket = makeSocket();
    const { onTypingStart } = makeTypingHandlers();
    onTypingStart(socket as never, { roomId: "room-1" });
    expect(socket.broadcast.to).toHaveBeenCalledWith("room-1");
    expect(socket._broadcastToMock.emit).toHaveBeenCalledWith(
      "typing:update",
      { roomId: "room-1", userId: "user-1", isTyping: true }
    );
  });

  it("onTypingStop broadcasts typing:update with isTyping false to the room", () => {
    const socket = makeSocket();
    const { onTypingStop } = makeTypingHandlers();
    onTypingStop(socket as never, { roomId: "room-1" });
    expect(socket._broadcastToMock.emit).toHaveBeenCalledWith(
      "typing:update",
      { roomId: "room-1", userId: "user-1", isTyping: false }
    );
  });

  it("does not broadcast typing to a room the socket has not joined", () => {
    const socket = makeSocket("user-1", []);
    const { onTypingStart, onTypingStop } = makeTypingHandlers();
    onTypingStart(socket as never, { roomId: "room-1" });
    onTypingStop(socket as never, { roomId: "room-1" });
    expect(socket.broadcast.to).not.toHaveBeenCalled();
  });

  it("ignores a malformed typing payload", () => {
    const socket = makeSocket();
    const { onTypingStart } = makeTypingHandlers();
    onTypingStart(socket as never, null);
    expect(socket.broadcast.to).not.toHaveBeenCalled();
  });
});
