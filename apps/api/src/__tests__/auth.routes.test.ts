import { describe, it, expect, vi } from "vitest";
import { buildApp } from "../app.js";
import type { PrismaClient } from "@prisma/client";

vi.mock("../services/github.service.js", () => ({
  fetchGitHubUser: vi.fn().mockResolvedValue({
    id: 1,
    login: "alice",
    email: "alice@example.com",
    avatar_url: "https://avatars.githubusercontent.com/u/1",
  }),
}));

const JWT_SECRET = "test-secret-at-least-32-chars-long!!";
const REFRESH_SECRET = "refresh-secret-at-least-32-chars!!";

const mockUser = {
  id: "user-1",
  email: "alice@example.com",
  username: "alice",
  avatarUrl: "https://avatars.githubusercontent.com/u/1",
  provider: "github",
  providerId: "gh-1",
  refreshToken: null,
  createdAt: new Date(),
};

const makePrisma = (overrides: Partial<PrismaClient> = {}) =>
  ({
    user: {
      upsert: vi.fn().mockResolvedValue(mockUser),
      findUnique: vi.fn().mockResolvedValue(mockUser),
      update: vi.fn().mockResolvedValue(mockUser),
    },
    ...overrides,
  }) as unknown as PrismaClient;

describe("GET /auth/github", () => {
  it("redirects to GitHub OAuth authorization URL", async () => {
    const app = buildApp({
      prisma: makePrisma(),
      jwtSecret: JWT_SECRET,
      refreshSecret: REFRESH_SECRET,
    });
    const res = await app.inject({ method: "GET", url: "/auth/github" });
    expect(res.statusCode).toBe(302);
    expect(res.headers["location"]).toContain("github.com");
    await app.close();
  });
});

describe("GET /auth/github/callback", () => {
  it("returns 400 when the code query param is missing", async () => {
    const app = buildApp({
      prisma: makePrisma(),
      jwtSecret: JWT_SECRET,
      refreshSecret: REFRESH_SECRET,
    });
    const res = await app.inject({
      method: "GET",
      url: "/auth/github/callback?state=s",
      cookies: { oauthState: "s" },
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it("hands the access token to the frontend in the URL fragment, not the query", async () => {
    const app = buildApp({
      prisma: makePrisma(),
      jwtSecret: JWT_SECRET,
      refreshSecret: REFRESH_SECRET,
    });
    const res = await app.inject({
      method: "GET",
      url: "/auth/github/callback?code=abc123&state=s",
      cookies: { oauthState: "s" },
    });
    expect(res.statusCode).toBe(302);
    expect(res.headers["location"]).toMatch(
      /^http:\/\/localhost:5173\/auth\/callback#token=[\w.-]+$/
    );
    await app.close();
  });
});

describe("refresh cookie", () => {
  it("is httpOnly, secure and sent on cross-site requests from the frontend", async () => {
    const app = buildApp({
      prisma: makePrisma(),
      jwtSecret: JWT_SECRET,
      refreshSecret: REFRESH_SECRET,
    });
    const res = await app.inject({
      method: "GET",
      url: "/auth/github/callback?code=abc123&state=s",
      cookies: { oauthState: "s" },
    });
    const cookie = res.cookies.find((c) => c.name === "refreshToken");
    expect(cookie).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "None",
      path: "/auth",
      maxAge: 604800,
    });
    await app.close();
  });
});

describe("POST /auth/refresh", () => {
  it("returns 401 when no refresh token cookie is present", async () => {
    const app = buildApp({
      prisma: makePrisma(),
      jwtSecret: JWT_SECRET,
      refreshSecret: REFRESH_SECRET,
    });
    const res = await app.inject({ method: "POST", url: "/auth/refresh" });
    expect(res.statusCode).toBe(401);
    await app.close();
  });
});

describe("DELETE /auth/logout", () => {
  it("clears the refresh token cookie and returns 204", async () => {
    const app = buildApp({
      prisma: makePrisma(),
      jwtSecret: JWT_SECRET,
      refreshSecret: REFRESH_SECRET,
    });
    const res = await app.inject({ method: "DELETE", url: "/auth/logout" });
    expect(res.statusCode).toBe(204);
    expect(res.headers["set-cookie"]).toBeDefined();
    await app.close();
  });
});

describe("GET /users/me", () => {
  it("returns 401 without Authorization header", async () => {
    const app = buildApp({
      prisma: makePrisma(),
      jwtSecret: JWT_SECRET,
      refreshSecret: REFRESH_SECRET,
    });
    const res = await app.inject({ method: "GET", url: "/users/me" });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("returns the current user with a valid token", async () => {
    const { signAccessToken } = await import("../services/token.service.js");
    const token = signAccessToken({ userId: "user-1", secret: JWT_SECRET });
    const app = buildApp({
      prisma: makePrisma(),
      jwtSecret: JWT_SECRET,
      refreshSecret: REFRESH_SECRET,
    });
    const res = await app.inject({
      method: "GET",
      url: "/users/me",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().username).toBe("alice");
    await app.close();
  });
});

const makeStatefulPrisma = () => {
  const store = { user: { ...mockUser, refreshToken: null as string | null } };
  return {
    user: {
      upsert: vi.fn(async () => store.user),
      findUnique: vi.fn(async () => store.user),
      update: vi.fn(async ({ data }: { data: { refreshToken: string | null } }) => {
        store.user = { ...store.user, ...data };
        return store.user;
      }),
    },
  } as unknown as PrismaClient;
};

const signIn = async (app: ReturnType<typeof buildApp>) => {
  const res = await app.inject({
    method: "GET",
    url: "/auth/github/callback?code=abc123&state=s",
    cookies: { oauthState: "s" },
  });
  const cookie = res.cookies.find((c) => c.name === "refreshToken");
  return cookie!.value;
};

describe("session lifecycle", () => {
  it("issues a new access token for a signed-in user's refresh cookie", async () => {
    const app = buildApp({
      prisma: makeStatefulPrisma(),
      jwtSecret: JWT_SECRET,
      refreshSecret: REFRESH_SECRET,
    });
    const refreshToken = await signIn(app);
    const res = await app.inject({
      method: "POST",
      url: "/auth/refresh",
      cookies: { refreshToken },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toHaveProperty("accessToken");
    await app.close();
  });

  it("rejects the refresh cookie after logout, even if it was copied", async () => {
    const app = buildApp({
      prisma: makeStatefulPrisma(),
      jwtSecret: JWT_SECRET,
      refreshSecret: REFRESH_SECRET,
    });
    const refreshToken = await signIn(app);
    const logout = await app.inject({
      method: "DELETE",
      url: "/auth/logout",
      cookies: { refreshToken },
    });
    expect(logout.statusCode).toBe(204);
    const res = await app.inject({
      method: "POST",
      url: "/auth/refresh",
      cookies: { refreshToken },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("logs out cleanly with an invalid refresh cookie", async () => {
    const prisma = makeStatefulPrisma();
    const app = buildApp({ prisma, jwtSecret: JWT_SECRET, refreshSecret: REFRESH_SECRET });
    const res = await app.inject({
      method: "DELETE",
      url: "/auth/logout",
      cookies: { refreshToken: "garbage" },
    });
    expect(res.statusCode).toBe(204);
    expect(prisma.user.update).not.toHaveBeenCalled();
    await app.close();
  });
});
