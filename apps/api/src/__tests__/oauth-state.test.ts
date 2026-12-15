import { describe, it, expect, vi } from "vitest";
import { buildApp } from "../app.js";
import type { PrismaClient } from "@prisma/client";

vi.mock("../services/github.service.js", () => ({
  fetchGitHubUser: vi
    .fn()
    .mockResolvedValue({ id: 1, login: "alice", email: "a@example.com", avatar_url: null }),
}));
vi.mock("../services/google.service.js", () => ({
  fetchGoogleUser: vi.fn().mockResolvedValue({ sub: "g-1", email: "a@example.com", picture: null }),
}));

const user = {
  id: "u1",
  username: "alice",
  email: "a@example.com",
  provider: "github",
  providerId: "1",
  refreshToken: null,
  avatarUrl: null,
  createdAt: new Date(),
};

const makeApp = () =>
  buildApp({
    prisma: {
      user: { findUnique: vi.fn().mockResolvedValue(user), update: vi.fn().mockResolvedValue(user) },
    } as unknown as PrismaClient,
    jwtSecret: "j".repeat(32),
    refreshSecret: "r".repeat(32),
  });

const startLogin = async (app: ReturnType<typeof makeApp>, provider: string) => {
  const res = await app.inject({ method: "GET", url: `/auth/${provider}` });
  const state = new URL(res.headers["location"] as string).searchParams.get("state");
  const cookie = res.cookies.find((c) => c.name === "oauthState");
  return { state, cookie };
};

describe.each(["github", "google"])("OAuth state — %s", (provider) => {
  it("sends a random state to the provider and remembers it in a short-lived cookie", async () => {
    const app = makeApp();
    const first = await startLogin(app, provider);
    const second = await startLogin(app, provider);
    expect(first.state).toMatch(/^[\w-]{43}$/);
    expect(first.state).not.toBe(second.state);
    expect(first.cookie).toMatchObject({
      value: first.state,
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
      path: "/auth",
      maxAge: 600,
    });
    await app.close();
  });

  it("completes sign-in when the returned state matches the cookie", async () => {
    const app = makeApp();
    const { state } = await startLogin(app, provider);
    const res = await app.inject({
      method: "GET",
      url: `/auth/${provider}/callback?code=abc&state=${state}`,
      cookies: { oauthState: state! },
    });
    expect(res.statusCode).toBe(302);
    expect(res.cookies.find((c) => c.name === "oauthState")?.value).toBe("");
    await app.close();
  });

  it("rejects a callback without a state", async () => {
    const app = makeApp();
    const { state } = await startLogin(app, provider);
    const res = await app.inject({
      method: "GET",
      url: `/auth/${provider}/callback?code=abc`,
      cookies: { oauthState: state! },
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it("rejects a callback whose state does not match the cookie", async () => {
    const app = makeApp();
    const { state } = await startLogin(app, provider);
    const res = await app.inject({
      method: "GET",
      url: `/auth/${provider}/callback?code=abc&state=attacker-state`,
      cookies: { oauthState: state! },
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it("rejects a callback when the state cookie is missing", async () => {
    const app = makeApp();
    const { state } = await startLogin(app, provider);
    const res = await app.inject({
      method: "GET",
      url: `/auth/${provider}/callback?code=abc&state=${state}`,
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });
});
