import { buildApp } from "./app.js";
import { createSocketServer } from "./socket/socket.server.js";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Redis } from "ioredis";
import { loadConfig } from "./config.js";

try {
  process.loadEnvFile(new URL("../.env", import.meta.url));
} catch {
  // .env is optional (e.g. when env vars are injected by the host)
}

const config = loadConfig(process.env);

const adapter = new PrismaPg(config.databaseUrl);
const prisma = new PrismaClient({ adapter });
const redis = new Redis(config.redisUrl);
const pubClient = new Redis(config.redisUrl);
const subClient = pubClient.duplicate();

const app = buildApp({
  prisma,
  jwtSecret: config.jwtSecret,
  refreshSecret: config.refreshSecret,
  corsOrigin: config.frontendUrl,
});

app.listen({ port: config.port, host: "0.0.0.0" }, (err, address) => {
  if (err) {
    console.error(err);
    process.exit(1);
  }

  createSocketServer({
    httpServer: app.server,
    prisma,
    redis,
    pubClient,
    subClient,
    jwtSecret: config.jwtSecret,
    corsOrigin: config.frontendUrl,
  });

  console.log(`API + Socket.IO listening at ${address}`);
});
