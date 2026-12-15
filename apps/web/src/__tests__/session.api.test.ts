import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";
import { refreshSession, endSession } from "../features/auth/session.api.js";

vi.mock("axios");

const deferred = <T,>() => {
  const handlers = {} as { resolve: (value: T) => void; reject: (reason: unknown) => void };
  const promise = new Promise<T>((resolve, reject) => Object.assign(handlers, { resolve, reject }));
  return { promise, ...handlers };
};

describe("session api", () => {
  beforeEach(() => vi.clearAllMocks());

  it("refreshes with the cookie and returns the new access token", async () => {
    vi.mocked(axios.post).mockResolvedValue({ data: { accessToken: "new-token" } });
    await expect(refreshSession()).resolves.toBe("new-token");
    expect(axios.post).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/refresh$/), null, { withCredentials: true });
  });

  it("shares one request between concurrent refreshes so token rotation cannot race", async () => {
    const response = deferred<{ data: unknown }>();
    vi.mocked(axios.post).mockReturnValue(response.promise);
    const first = refreshSession();
    const second = refreshSession();
    response.resolve({ data: { accessToken: "shared" } });
    await expect(Promise.all([first, second])).resolves.toEqual(["shared", "shared"]);
    expect(axios.post).toHaveBeenCalledTimes(1);
  });

  it("starts a new request once the previous refresh has settled", async () => {
    vi.mocked(axios.post).mockRejectedValueOnce(new Error("401")).mockResolvedValueOnce({ data: { accessToken: "second" } });
    await expect(refreshSession()).rejects.toThrow("401");
    await expect(refreshSession()).resolves.toBe("second");
    expect(axios.post).toHaveBeenCalledTimes(2);
  });

  it("rejects a refresh response without an access token", async () => {
    vi.mocked(axios.post).mockResolvedValue({ data: {} });
    await expect(refreshSession()).rejects.toThrow();
  });

  it("ends the session with the cookie", async () => {
    vi.mocked(axios.delete).mockResolvedValue({ status: 204 });
    await endSession();
    expect(axios.delete).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/logout$/), { withCredentials: true });
  });
});
