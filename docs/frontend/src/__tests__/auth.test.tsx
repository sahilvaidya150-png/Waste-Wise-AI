import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "../contexts/AuthContext";
import MainLayout from "../layouts/MainLayout";

afterEach(() => {
  vi.unstubAllGlobals();
});

function AuthStatus() {
  const { status } = useAuth();
  return <span data-testid="auth-status">{status}</span>;
}

describe("authentication route gate", () => {
  it("shows login instead of private pages when the session is unauthorized", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ detail: "Authentication is required." }), {
        status: 401,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <MainLayout />
      </AuthProvider>,
    );

    expect(screen.getByRole("status").textContent).toContain("Checking your secure session");
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Welcome back" })).not.toBeNull();
    });
    expect(screen.queryByRole("navigation", { name: "Main navigation" })).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain("/api/v1/auth/session");
  });

  it("expires the frontend session when the server-provided expiration is reached", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: { user_id: 1, username: "test-user" },
          csrf_token: "test-csrf-token",
          expires_at: new Date(Date.now() + 100).toISOString(),
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <AuthStatus />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("auth-status").textContent).toBe("authenticated");
    });
    await waitFor(() => {
      expect(screen.getByTestId("auth-status").textContent).toBe("unauthenticated");
    });
  });
});
