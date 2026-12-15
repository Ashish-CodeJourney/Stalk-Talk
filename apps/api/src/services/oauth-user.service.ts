import type { PrismaClient } from "@prisma/client";

export type OAuthProfile = {
  provider: string;
  providerId: string;
  email: string;
  username: string;
  avatarUrl: string | null;
};

type FindOrCreateArgs = { prisma: PrismaClient; profile: OAuthProfile };

const MAX_USERNAME_ATTEMPTS = 50;

const candidates = (base: string) =>
  Array.from({ length: MAX_USERNAME_ATTEMPTS }, (_, i) => (i === 0 ? base : `${base}_${i + 1}`));

const freeUsername = async (prisma: PrismaClient, base: string) => {
  for (const candidate of candidates(base)) {
    const taken = await prisma.user.findUnique({ where: { username: candidate } });
    if (!taken) return candidate;
  }
  return `${base}_${crypto.randomUUID().slice(0, 8)}`;
};

export const findOrCreateOAuthUser = async ({ prisma, profile }: FindOrCreateArgs) => {
  const { provider, providerId, email, avatarUrl } = profile;
  const existing = await prisma.user.findUnique({
    where: { provider_providerId: { provider, providerId } },
  });
  if (existing) {
    return prisma.user.update({ where: { id: existing.id }, data: { email, avatarUrl } });
  }
  const username = await freeUsername(prisma, profile.username);
  return prisma.user.create({ data: { provider, providerId, email, avatarUrl, username } });
};
