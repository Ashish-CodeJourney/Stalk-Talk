import { randomBytes, timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";

const STATE_COOKIE = "oauthState";
const STATE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/auth",
  maxAge: 10 * 60,
} as const;

export const issueOAuthState = (reply: FastifyReply) => {
  const state = randomBytes(32).toString("base64url");
  reply.setCookie(STATE_COOKIE, state, STATE_COOKIE_OPTIONS);
  return state;
};

const sameString = (a: string, b: string) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

export const consumeOAuthState = (
  req: FastifyRequest,
  reply: FastifyReply,
  returned: string | undefined
) => {
  const expected = req.cookies[STATE_COOKIE];
  reply.clearCookie(STATE_COOKIE, STATE_COOKIE_OPTIONS);
  return Boolean(expected && returned && sameString(expected, returned));
};
