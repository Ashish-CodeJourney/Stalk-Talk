import { z } from "zod";

const GitHubProfileSchema = z.object({
  id: z.number(),
  login: z.string().min(1),
  email: z.string().nullable(),
  avatar_url: z.string(),
});

const GitHubEmailsSchema = z.array(
  z.object({ email: z.string(), primary: z.boolean(), verified: z.boolean() })
);

type GitHubUser = Omit<z.infer<typeof GitHubProfileSchema>, "email"> & { email: string };

type FetchOptions = { code: string; clientId: string; clientSecret: string };

const githubGet = (url: string, accessToken: string) =>
  fetch(url, { headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" } }).then((r) =>
    r.json()
  );

const primaryVerifiedEmail = async (accessToken: string) => {
  const emails = GitHubEmailsSchema.safeParse(await githubGet("https://api.github.com/user/emails", accessToken));
  return emails.success ? emails.data.find((e) => e.primary && e.verified)?.email : undefined;
};

export const fetchGitHubUser = async ({ code, clientId, clientSecret }: FetchOptions): Promise<GitHubUser> => {
  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code }),
  });
  const { access_token } = (await tokenRes.json()) as { access_token: string };

  const profile = GitHubProfileSchema.parse(await githubGet("https://api.github.com/user", access_token));
  const email =
    profile.email ??
    (await primaryVerifiedEmail(access_token)) ??
    `${profile.id}+${profile.login}@users.noreply.github.com`;

  return { ...profile, email };
};
