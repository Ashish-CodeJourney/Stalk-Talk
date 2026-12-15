import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { HomePage } from "../features/home/HomePage.js";
import { AuthContext, type AuthContextValue } from "../features/auth/AuthContext.js";

const renderHome = (auth: Partial<AuthContextValue> = {}) =>
  render(
    <AuthContext.Provider
      value={{ token: null, isAuthenticated: false, isRestoring: false, login: () => {}, logout: () => {}, ...auth }}
    >
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/chat" element={<div>Rooms page</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );

describe("HomePage", () => {
  it("links GitHub sign-in to the API's OAuth endpoint, not the web app's own origin", () => {
    renderHome();
    const link = screen.getByRole("link", { name: /sign in with github/i });
    expect(link).toHaveAttribute("href", expect.stringMatching(/^https?:\/\/.+\/auth\/github$/));
  });

  it("sends a signed-in visitor straight to their rooms", () => {
    renderHome({ token: "t", isAuthenticated: true });
    expect(screen.getByText("Rooms page")).toBeInTheDocument();
  });
});
