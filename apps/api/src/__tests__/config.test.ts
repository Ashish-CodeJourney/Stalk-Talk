import { describe, it, expect } from "vitest";
import { loadConfig } from "../config.js";

const validEnv = () => ({
  JWT_SECRET: "a".repeat(32),
  REFRESH_SECRET: "b".repeat(32),
});

describe("loadConfig", () => {
  it("uses local development defaults for infrastructure settings", () => {
    expect(loadConfig(validEnv())).toEqual({
      databaseUrl: "postgresql://stalktalk:stalktalk@localhost:5433/stalktalk",
      redisUrl: "redis://localhost:6379",
      jwtSecret: "a".repeat(32),
      refreshSecret: "b".repeat(32),
      frontendUrl: "http://localhost:5173",
      port: 5000,
    });
  });

  it("reads every setting from the environment", () => {
    const config = loadConfig({
      ...validEnv(),
      DATABASE_URL: "postgresql://prod/db",
      REDIS_URL: "redis://prod:6379",
      FRONTEND_URL: "https://chat.example.com",
      PORT: "10000",
    });
    expect(config).toMatchObject({
      databaseUrl: "postgresql://prod/db",
      redisUrl: "redis://prod:6379",
      frontendUrl: "https://chat.example.com",
      port: 10000,
    });
  });

  it("refuses to start without a JWT secret", () => {
    expect(() => loadConfig({ REFRESH_SECRET: "b".repeat(32) })).toThrow(/JWT_SECRET/);
  });

  it("refuses to start without a refresh secret", () => {
    expect(() => loadConfig({ JWT_SECRET: "a".repeat(32) })).toThrow(/REFRESH_SECRET/);
  });

  it("refuses secrets shorter than 32 characters", () => {
    expect(() => loadConfig({ ...validEnv(), JWT_SECRET: "a".repeat(31) })).toThrow(/JWT_SECRET/);
  });

  it("refuses identical access and refresh secrets", () => {
    const secret = "s".repeat(32);
    expect(() => loadConfig({ JWT_SECRET: secret, REFRESH_SECRET: secret })).toThrow(/must differ/);
  });

  it("refuses a non-numeric port", () => {
    expect(() => loadConfig({ ...validEnv(), PORT: "web" })).toThrow(/PORT/);
  });
});
