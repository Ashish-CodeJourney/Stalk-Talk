import { describe, it, expect } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { findOrCreateOAuthUser, type OAuthProfile } from "../services/oauth-user.service.js";

type StoredUser = OAuthProfile & { id: string };

const makeUserStore = (initial: StoredUser[] = []) => {
  const state = { users: [...initial] };
  const prisma = {
    user: {
      findUnique: async ({ where }: { where: { username?: string; provider_providerId?: { provider: string; providerId: string } } }) =>
        state.users.find((u) =>
          where.username !== undefined
            ? u.username === where.username
            : u.provider === where.provider_providerId?.provider && u.providerId === where.provider_providerId?.providerId
        ) ?? null,
      create: async ({ data }: { data: OAuthProfile }) => {
        const user = { ...data, id: `user-${state.users.length + 1}` };
        state.users = [...state.users, user];
        return user;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<OAuthProfile> }) => {
        state.users = state.users.map((u) => (u.id === where.id ? { ...u, ...data } : u));
        return state.users.find((u) => u.id === where.id)!;
      },
    },
  } as unknown as PrismaClient;
  return { prisma, users: () => state.users };
};

const profile = (overrides: Partial<OAuthProfile> = {}): OAuthProfile => ({
  provider: "google",
  providerId: "g-1",
  email: "john@a.com",
  username: "john",
  avatarUrl: null,
  ...overrides,
});

describe("findOrCreateOAuthUser", () => {
  it("creates a new user with their preferred username", async () => {
    const store = makeUserStore();
    const user = await findOrCreateOAuthUser({ prisma: store.prisma, profile: profile() });
    expect(user).toMatchObject({ username: "john", provider: "google", providerId: "g-1" });
    expect(store.users()).toHaveLength(1);
  });

  it("returns the existing user on a repeat sign-in and refreshes their avatar", async () => {
    const store = makeUserStore();
    const first = await findOrCreateOAuthUser({ prisma: store.prisma, profile: profile() });
    const again = await findOrCreateOAuthUser({
      prisma: store.prisma,
      profile: profile({ avatarUrl: "https://example.com/new.png", username: "john" }),
    });
    expect(again.id).toBe(first.id);
    expect(again.avatarUrl).toBe("https://example.com/new.png");
    expect(store.users()).toHaveLength(1);
  });

  it("keeps the existing username on repeat sign-in even if their preferred one changed", async () => {
    const store = makeUserStore();
    await findOrCreateOAuthUser({ prisma: store.prisma, profile: profile() });
    const again = await findOrCreateOAuthUser({ prisma: store.prisma, profile: profile({ username: "johnny" }) });
    expect(again.username).toBe("john");
  });

  it("adds a numeric suffix when the preferred username is taken by someone else", async () => {
    const store = makeUserStore();
    await findOrCreateOAuthUser({ prisma: store.prisma, profile: profile() });
    const second = await findOrCreateOAuthUser({
      prisma: store.prisma,
      profile: profile({ providerId: "g-2", email: "john@b.com" }),
    });
    expect(second.username).toBe("john_2");
  });

  it("keeps counting until it finds a free username", async () => {
    const store = makeUserStore();
    await findOrCreateOAuthUser({ prisma: store.prisma, profile: profile({ providerId: "g-1" }) });
    await findOrCreateOAuthUser({ prisma: store.prisma, profile: profile({ providerId: "g-2" }) });
    const third = await findOrCreateOAuthUser({ prisma: store.prisma, profile: profile({ providerId: "g-3" }) });
    expect(third.username).toBe("john_3");
  });

  it("treats the same person on another provider as a separate account", async () => {
    const store = makeUserStore();
    await findOrCreateOAuthUser({ prisma: store.prisma, profile: profile({ provider: "github", providerId: "1" }) });
    const google = await findOrCreateOAuthUser({ prisma: store.prisma, profile: profile({ provider: "google", providerId: "1" }) });
    expect(google.username).toBe("john_2");
    expect(store.users()).toHaveLength(2);
  });
});
