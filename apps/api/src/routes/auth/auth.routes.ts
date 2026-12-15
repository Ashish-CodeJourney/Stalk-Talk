import type { FastifyInstance } from "fastify";
import type { AuthedRouteOptions } from "../../app.js";
import { REFRESH_COOKIE, REFRESH_COOKIE_OPTIONS } from "./refresh-cookie.js";
import { issueOAuthState, consumeOAuthState } from "./oauth-state.js";
import {
  signAccessToken,
  signRefreshToken,
  hashToken,
  verifyTokenHash,
  verifyAccessToken,
} from "../../services/token.service.js";
import { fetchGitHubUser } from "../../services/github.service.js";

const GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize";

export const authRoutes = async (app: FastifyInstance, opts: AuthedRouteOptions) => {
  const { prisma, jwtSecret, refreshSecret } = opts;

  const clientId = process.env["GITHUB_CLIENT_ID"] ?? "dev-client-id";
  const clientSecret = process.env["GITHUB_CLIENT_SECRET"] ?? "";
  const frontendUrl = process.env["FRONTEND_URL"] ?? "http://localhost:5173";

  const userIdFromRefreshToken = (token: string) => {
    try {
      return verifyAccessToken({ token, secret: refreshSecret }).userId;
    } catch {
      return undefined;
    }
  };

  app.get("/auth/github", async (_req, reply) => {
    const params = new URLSearchParams({
      client_id: clientId,
      scope: "user:email",
      state: issueOAuthState(reply),
    });
    return reply.redirect(`${GITHUB_AUTHORIZE_URL}?${params}`);
  });

  app.get<{ Querystring: { code?: string; state?: string } }>(
    "/auth/github/callback",
    async (req, reply) => {
      const { code, state } = req.query;
      if (!consumeOAuthState(req, reply, state))
        return reply.status(400).send({ error: "Invalid OAuth state" });
      if (!code) return reply.status(400).send({ error: "Missing code" });

      const githubUser = await fetchGitHubUser({ code, clientId, clientSecret });

      const user = await prisma.user.upsert({
        where: { provider_providerId: { provider: "github", providerId: String(githubUser.id) } },
        update: { email: githubUser.email, avatarUrl: githubUser.avatar_url },
        create: {
          email: githubUser.email,
          username: githubUser.login,
          avatarUrl: githubUser.avatar_url,
          provider: "github",
          providerId: String(githubUser.id),
        },
      });

      const accessToken = signAccessToken({ userId: user.id, secret: jwtSecret });
      const refreshToken = signRefreshToken({ userId: user.id, secret: refreshSecret });
      const hashedRefresh = await hashToken(refreshToken);

      await prisma.user.update({ where: { id: user.id }, data: { refreshToken: hashedRefresh } });

      reply.setCookie(REFRESH_COOKIE, refreshToken, REFRESH_COOKIE_OPTIONS);
      return reply.redirect(`${frontendUrl}/auth/callback#token=${accessToken}`);
    }
  );

  app.post("/auth/refresh", async (req, reply) => {
    const token = req.cookies[REFRESH_COOKIE];
    if (!token) return reply.status(401).send({ error: "No refresh token" });

    let userId: string;
    try {
      ({ userId } = verifyAccessToken({ token, secret: refreshSecret }));
    } catch {
      return reply.status(401).send({ error: "Invalid refresh token" });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user?.refreshToken) return reply.status(401).send({ error: "Token revoked" });

    const valid = await verifyTokenHash(token, user.refreshToken);
    if (!valid) return reply.status(401).send({ error: "Token mismatch" });

    const accessToken = signAccessToken({ userId, secret: jwtSecret });
    const newRefresh = signRefreshToken({ userId, secret: refreshSecret });
    const hashed = await hashToken(newRefresh);
    await prisma.user.update({ where: { id: userId }, data: { refreshToken: hashed } });

    reply.setCookie(REFRESH_COOKIE, newRefresh, REFRESH_COOKIE_OPTIONS);
    return { accessToken };
  });

  app.delete("/auth/logout", async (req, reply) => {
    const token = req.cookies[REFRESH_COOKIE];
    const userId = token ? userIdFromRefreshToken(token) : undefined;
    if (userId) await prisma.user.update({ where: { id: userId }, data: { refreshToken: null } });
    reply.clearCookie(REFRESH_COOKIE, REFRESH_COOKIE_OPTIONS);
    return reply.status(204).send();
  });
};
