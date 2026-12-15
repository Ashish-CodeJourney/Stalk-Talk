import { z } from "zod";

const EnvSchema = z
  .object({
    DATABASE_URL: z.string().min(1).default("postgresql://stalktalk:stalktalk@localhost:5433/stalktalk"),
    REDIS_URL: z.string().min(1).default("redis://localhost:6379"),
    JWT_SECRET: z.string({ error: "JWT_SECRET is required" }).min(32, "JWT_SECRET must be at least 32 characters"),
    REFRESH_SECRET: z
      .string({ error: "REFRESH_SECRET is required" })
      .min(32, "REFRESH_SECRET must be at least 32 characters"),
    FRONTEND_URL: z.url().default("http://localhost:5173"),
    PORT: z.coerce.number({ error: "PORT must be a number" }).int().positive().default(5000),
  })
  .refine((env) => env.JWT_SECRET !== env.REFRESH_SECRET, {
    message: "JWT_SECRET and REFRESH_SECRET must differ",
    path: ["REFRESH_SECRET"],
  });

export type Config = {
  databaseUrl: string;
  redisUrl: string;
  jwtSecret: string;
  refreshSecret: string;
  frontendUrl: string;
  port: number;
};

export const loadConfig = (env: Record<string, string | undefined>): Config => {
  const result = EnvSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid configuration: ${result.error.issues.map((i) => i.message).join("; ")}`);
  }
  const e = result.data;
  return {
    databaseUrl: e.DATABASE_URL,
    redisUrl: e.REDIS_URL,
    jwtSecret: e.JWT_SECRET,
    refreshSecret: e.REFRESH_SECRET,
    frontendUrl: e.FRONTEND_URL,
    port: e.PORT,
  };
};
