import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useAuth } from "../features/auth/useAuth.js";
import * as sessionApi from "../features/auth/session.api.js";

vi.mock("../features/auth/session.api.js");

const NOW = 1_700_000_000_000;

const base64url = (value: object) =>
  btoa(JSON.stringify(value)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

const makeToken = (expiresInMs: number, id = "t") =>
  `${base64url({ alg: "HS256" })}.${base64url({ userId: "u1", jti: id, exp: Math.floor((NOW + expiresInMs) / 1000) })}.sig`;

const FIFTEEN_MIN = 15 * 60 * 1000;

describe("useAuth", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
    vi.mocked(sessionApi.refreshSession).mockRejectedValue(new Error("no session"));
    vi.mocked(sessionApi.endSession).mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is anonymous once restoring finds no session", async () => {
    const { result } = renderHook(() => useAuth());
    expect(result.current.isRestoring).toBe(true);
    await waitFor(() => expect(result.current.isRestoring).toBe(false));
    expect(result.current.token).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it("restores the session from the refresh cookie when the tab has no token", async () => {
    vi.mocked(sessionApi.refreshSession).mockResolvedValue("restored-token");
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.token).toBe("restored-token"));
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.isRestoring).toBe(false);
    expect(sessionStorage.getItem("accessToken")).toBe("restored-token");
  });

  it("uses a token already stored in the tab without restoring", () => {
    sessionStorage.setItem("accessToken", "persisted-token");
    const { result } = renderHook(() => useAuth());
    expect(result.current.token).toBe("persisted-token");
    expect(result.current.isRestoring).toBe(false);
    expect(sessionApi.refreshSession).not.toHaveBeenCalled();
  });

  it("stores the token after login", async () => {
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.isRestoring).toBe(false));
    act(() => result.current.login("my-access-token"));
    expect(result.current.token).toBe("my-access-token");
    expect(sessionStorage.getItem("accessToken")).toBe("my-access-token");
  });

  it("ends the server session and clears the token on logout", async () => {
    sessionStorage.setItem("accessToken", "persisted-token");
    const { result } = renderHook(() => useAuth());
    act(() => result.current.logout());
    expect(sessionApi.endSession).toHaveBeenCalled();
    expect(result.current.token).toBeNull();
    expect(sessionStorage.getItem("accessToken")).toBeNull();
  });

  it("still signs out locally when the server cannot be reached", async () => {
    vi.mocked(sessionApi.endSession).mockRejectedValue(new Error("offline"));
    sessionStorage.setItem("accessToken", "persisted-token");
    const { result } = renderHook(() => useAuth());
    act(() => result.current.logout());
    expect(result.current.token).toBeNull();
  });

  it("refreshes the access token a minute before it expires", async () => {
    vi.useFakeTimers({ now: NOW });
    const next = makeToken(FIFTEEN_MIN, "next");
    vi.mocked(sessionApi.refreshSession).mockResolvedValue(next);
    sessionStorage.setItem("accessToken", makeToken(FIFTEEN_MIN));
    const { result } = renderHook(() => useAuth());

    await act(() => vi.advanceTimersByTimeAsync(FIFTEEN_MIN - 61_000));
    expect(sessionApi.refreshSession).not.toHaveBeenCalled();

    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(sessionApi.refreshSession).toHaveBeenCalledTimes(1);
    expect(result.current.token).toBe(next);
  });

  it("refreshes straight away when the stored token is about to expire", async () => {
    vi.useFakeTimers({ now: NOW });
    vi.mocked(sessionApi.refreshSession).mockResolvedValue("fresh");
    sessionStorage.setItem("accessToken", makeToken(30_000));
    const { result } = renderHook(() => useAuth());
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current.token).toBe("fresh");
  });

  it("signs out when a scheduled refresh is rejected", async () => {
    vi.useFakeTimers({ now: NOW });
    sessionStorage.setItem("accessToken", makeToken(FIFTEEN_MIN));
    const { result } = renderHook(() => useAuth());
    await act(() => vi.advanceTimersByTimeAsync(FIFTEEN_MIN));
    expect(result.current.token).toBeNull();
    expect(sessionStorage.getItem("accessToken")).toBeNull();
  });

  it("does not schedule a refresh for a token it cannot read", async () => {
    vi.useFakeTimers({ now: NOW });
    sessionStorage.setItem("accessToken", "not-a-jwt");
    const { result } = renderHook(() => useAuth());
    await act(() => vi.advanceTimersByTimeAsync(60 * 60 * 1000));
    expect(sessionApi.refreshSession).not.toHaveBeenCalled();
    expect(result.current.token).toBe("not-a-jwt");
  });
});
