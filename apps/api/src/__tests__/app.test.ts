import { describe, it, expect } from "vitest";
import { buildApp } from "../app.js";

describe("buildApp", () => {
  it("returns a Fastify instance", async () => {
    const app = buildApp();
    expect(app).toBeDefined();
    await app.close();
  });

  it("GET /health returns 200 with status ok", async () => {
    const app = buildApp();
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });
  });

  it("CORS preflight allows DELETE so cross-origin logout works", async () => {
    const app = buildApp({ corsOrigin: "https://web.example.com" });
    const response = await app.inject({
      method: "OPTIONS",
      url: "/auth/logout",
      headers: {
        origin: "https://web.example.com",
        "access-control-request-method": "DELETE",
      },
    });
    expect(response.statusCode).toBe(204);
    expect(response.headers["access-control-allow-methods"]).toContain("DELETE");
    await app.close();
  });

  it("allows credentialed requests from the configured frontend origin", async () => {
    const app = buildApp({ corsOrigin: "https://web.example.com" });
    const response = await app.inject({
      method: "GET",
      url: "/health",
      headers: { origin: "https://web.example.com" },
    });
    expect(response.headers["access-control-allow-origin"]).toBe("https://web.example.com");
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
    await app.close();
  });

  it("does not grant CORS access to other origins", async () => {
    const app = buildApp({ corsOrigin: "https://web.example.com" });
    const response = await app.inject({
      method: "GET",
      url: "/health",
      headers: { origin: "https://evil.example.com" },
    });
    expect(response.headers["access-control-allow-origin"]).not.toBe("https://evil.example.com");
    await app.close();
  });

  it("defaults the CORS origin to the local Vite dev server", async () => {
    const app = buildApp();
    const response = await app.inject({
      method: "GET",
      url: "/health",
      headers: { origin: "http://localhost:5173" },
    });
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    await app.close();
  });

  it("unknown route returns 404", async () => {
    const app = buildApp();
    const response = await app.inject({ method: "GET", url: "/not-a-route" });
    expect(response.statusCode).toBe(404);
    await app.close();
  });
});
