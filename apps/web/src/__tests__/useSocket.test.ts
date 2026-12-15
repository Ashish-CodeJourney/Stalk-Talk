import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useSocket } from "../features/chat/useSocket.js";

vi.mock("socket.io-client", () => {
  const socket = {
    on: vi.fn(),
    off: vi.fn(),
    emit: vi.fn(),
    disconnect: vi.fn(),
    connected: false,
  };
  return { io: vi.fn().mockReturnValue(socket) };
});

import { io } from "socket.io-client";

type AuthCallback = (cb: (data: object) => void) => void;

const handshakeToken = () => {
  const options = vi.mocked(io).mock.calls.at(-1)?.[1] as { auth: AuthCallback };
  const received: object[] = [];
  options.auth((data) => received.push(data));
  return received[0];
};

describe("useSocket", () => {
  beforeEach(() => vi.clearAllMocks());

  it("hands the current token to the server in the handshake", () => {
    renderHook(() => useSocket("my-token"));
    expect(handshakeToken()).toEqual({ token: "my-token" });
  });

  it("returns the socket once connected", () => {
    const { result } = renderHook(() => useSocket("my-token"));
    expect(result.current).toBe(vi.mocked(io).mock.results[0]?.value);
  });

  it("keeps the same connection when the access token is refreshed", () => {
    const { rerender } = renderHook(({ token }) => useSocket(token), { initialProps: { token: "old" } });
    rerender({ token: "new" });
    expect(io).toHaveBeenCalledTimes(1);
    expect(vi.mocked(io).mock.results[0]?.value.disconnect).not.toHaveBeenCalled();
  });

  it("uses the refreshed token when it next reconnects", () => {
    const { rerender } = renderHook(({ token }) => useSocket(token), { initialProps: { token: "old" } });
    rerender({ token: "new" });
    expect(handshakeToken()).toEqual({ token: "new" });
  });

  it("disconnects when the user signs out", () => {
    const { rerender, result } = renderHook(({ token }: { token: string | null }) => useSocket(token), {
      initialProps: { token: "tok" as string | null },
    });
    const socket = vi.mocked(io).mock.results[0]?.value;
    rerender({ token: null });
    expect(socket.disconnect).toHaveBeenCalled();
    expect(result.current).toBeNull();
  });

  it("disconnects on unmount", () => {
    const { unmount } = renderHook(() => useSocket("tok"));
    const socket = vi.mocked(io).mock.results[0]?.value;
    unmount();
    expect(socket.disconnect).toHaveBeenCalled();
  });

  it("does not create a socket when token is null", () => {
    const { result } = renderHook(() => useSocket(null));
    expect(io).not.toHaveBeenCalled();
    expect(result.current).toBeNull();
  });
});
