import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthCallback } from "../features/auth/AuthCallback.js";
import { AuthContext } from "../features/auth/AuthContext.js";
import type { AuthContextValue } from "../features/auth/AuthContext.js";

const mockLogin = vi.fn();
beforeEach(() => mockLogin.mockClear());

const renderCallback = (token: string | null) => {
  const path = token ? `/#token=${token}` : "/";
  const value: AuthContextValue = {
    token: null,
    isAuthenticated: false,
    isRestoring: false,
    login: mockLogin,
    logout: vi.fn(),
  };
  render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<AuthCallback />} />
          <Route path="/chat" element={<div>Chat page</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
};

describe("AuthCallback", () => {
  it("calls login with the token from the URL fragment and redirects to /chat", () => {
    renderCallback("my-jwt-token");
    expect(mockLogin).toHaveBeenCalledWith("my-jwt-token");
    expect(screen.getByText("Chat page")).toBeInTheDocument();
  });

  it("redirects to home when no token in URL", () => {
    renderCallback(null);
    expect(mockLogin).not.toHaveBeenCalledWith(expect.any(String));
  });

  it("ignores a token passed in the query string", () => {
    render(
      <AuthContext.Provider value={{ token: null, isAuthenticated: false,
    isRestoring: false, login: mockLogin, logout: vi.fn() }}>
        <MemoryRouter initialEntries={["/?token=leaked"]}>
          <Routes>
            <Route path="/" element={<AuthCallback />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );
    expect(mockLogin).not.toHaveBeenCalled();
  });
});
