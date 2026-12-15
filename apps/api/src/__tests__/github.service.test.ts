import { describe, it, expect, vi, afterEach } from "vitest";
import { fetchGitHubUser } from "../services/github.service.js";

type Routes = Record<string, unknown>;

const stubGitHub = (routes: Routes) => {
  const fetchMock = vi.fn(async (url: string) => ({ json: async () => routes[url] }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const baseRoutes = (user: object, emails: unknown = []) => ({
  "https://github.com/login/oauth/access_token": { access_token: "gho_token" },
  "https://api.github.com/user": { id: 42, login: "octo", avatar_url: "https://a/42", ...user },
  "https://api.github.com/user/emails": emails,
});

const options = { code: "c", clientId: "id", clientSecret: "secret" };

describe("fetchGitHubUser", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses the public profile email when there is one", async () => {
    const fetchMock = stubGitHub(baseRoutes({ email: "octo@example.com" }));
    await expect(fetchGitHubUser(options)).resolves.toMatchObject({ id: 42, login: "octo", email: "octo@example.com" });
    expect(fetchMock).not.toHaveBeenCalledWith("https://api.github.com/user/emails", expect.anything());
  });

  it("falls back to the primary verified email when the profile email is private", async () => {
    stubGitHub(
      baseRoutes({ email: null }, [
        { email: "old@example.com", primary: false, verified: true },
        { email: "unverified@example.com", primary: true, verified: false },
        { email: "main@example.com", primary: true, verified: true },
      ])
    );
    await expect(fetchGitHubUser(options)).resolves.toMatchObject({ email: "main@example.com" });
  });

  it("falls back to GitHub's noreply address when no verified primary email is available", async () => {
    stubGitHub(baseRoutes({ email: null }, [{ email: "x@example.com", primary: true, verified: false }]));
    await expect(fetchGitHubUser(options)).resolves.toMatchObject({ email: "42+octo@users.noreply.github.com" });
  });

  it("falls back to the noreply address when the emails endpoint returns an error object", async () => {
    stubGitHub(baseRoutes({ email: null }, { message: "Requires authentication" }));
    await expect(fetchGitHubUser(options)).resolves.toMatchObject({ email: "42+octo@users.noreply.github.com" });
  });
});
