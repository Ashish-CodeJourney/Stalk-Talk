export const REFRESH_COOKIE = "refreshToken";

export const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "none",
  path: "/auth",
  maxAge: 7 * 24 * 60 * 60,
} as const;
