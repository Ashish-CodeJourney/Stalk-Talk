import { describe, it, expect } from "vitest";
import { AccessTokenResponseSchema } from "../auth.schema.js";

describe("AccessTokenResponseSchema", () => {
  it("accepts a response carrying an access token", () => {
    expect(AccessTokenResponseSchema.parse({ accessToken: "a.b.c" })).toEqual({ accessToken: "a.b.c" });
  });

  it("rejects a response without an access token", () => {
    expect(() => AccessTokenResponseSchema.parse({})).toThrow();
  });

  it("rejects an empty access token", () => {
    expect(() => AccessTokenResponseSchema.parse({ accessToken: "" })).toThrow();
  });
});
