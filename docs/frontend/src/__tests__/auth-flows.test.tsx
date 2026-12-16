import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AuthFlow from "../pages/AuthFlow";

const mocked = vi.hoisted(() => ({
  completePasswordReset: vi.fn(),
  registerAccount: vi.fn(),
  requestPasswordReset: vi.fn(),
  requestUsernameRecovery: vi.fn(),
  verifyEmail: vi.fn(),
}));

vi.mock("../services/auth", () => ({
  completePasswordReset: mocked.completePasswordReset,
  registerAccount: mocked.registerAccount,
  requestPasswordReset: mocked.requestPasswordReset,
  requestUsernameRecovery: mocked.requestUsernameRecovery,
  verifyEmail: mocked.verifyEmail,
}));

vi.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({
    login: vi.fn().mockResolvedValue(undefined),
    error: null,
  }),
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocked.registerAccount.mockResolvedValue({ message: "Verification sent." });
  mocked.requestPasswordReset.mockResolvedValue({
    message: "If the address is eligible, instructions will be sent to that mailbox.",
  });
  mocked.requestUsernameRecovery.mockResolvedValue({
    message: "If the address is eligible, instructions will be sent to that mailbox.",
  });
  mocked.completePasswordReset.mockResolvedValue({ message: "Password updated." });
  mocked.verifyEmail.mockResolvedValue({ message: "Email verified." });
});

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("public authentication flows", () => {
  it("navigates from sign-in to signup and submits only validated matching passwords", async () => {
    render(<AuthFlow />);
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "A User" } });
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "a-user" } });
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "user@example.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "a-secure-password-123" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "not-the-same" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(mocked.registerAccount).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "a-secure-password-123" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Check your inbox")).toBeTruthy();
    expect(mocked.registerAccount).toHaveBeenCalledWith({
      full_name: "A User",
      username: "a-user",
      email: "user@example.test",
      password: "a-secure-password-123",
    });
  });

  it("uses the same generic response view for password and username recovery", async () => {
    render(<AuthFlow />);
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
    fireEvent.change(screen.getByLabelText("Registered email address"), {
      target: { value: "person@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByText(/If the address is eligible/)).toBeTruthy();
    expect(mocked.requestPasswordReset).toHaveBeenCalledWith("person@example.test");

    fireEvent.click(screen.getByRole("button", { name: "Forgot username instead?" }));
    fireEvent.change(screen.getByLabelText("Registered email address"), {
      target: { value: "person@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Email my username" }));
    expect(await screen.findByText(/If the address is eligible/)).toBeTruthy();
    expect(mocked.requestUsernameRecovery).toHaveBeenCalledWith("person@example.test");
  });

  it("removes reset tokens from the URL and requires matching new passwords", async () => {
    window.history.replaceState(null, "", "/#/auth/reset-password?token=one-time-reset-token-1234567890");
    render(<AuthFlow />);

    await waitFor(() => {
      expect(mocked.completePasswordReset).not.toHaveBeenCalled();
      expect(window.location.hash).toBe("#/auth/reset-password");
    });
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: "a-secure-reset-password-123" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "different-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(mocked.completePasswordReset).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "a-secure-reset-password-123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    expect(await screen.findByText("Password updated")).toBeTruthy();
    expect(mocked.completePasswordReset).toHaveBeenCalledWith(
      "one-time-reset-token-1234567890",
      "a-secure-reset-password-123",
    );
  });

  it("automatically verifies the email token from the email link", async () => {
    window.history.replaceState(null, "", "/#/auth/verify-email?token=email-token-12345678901234567890");
    render(<AuthFlow />);

    expect(await screen.findByText("Email verified.")).toBeTruthy();
    expect(mocked.verifyEmail).toHaveBeenCalledWith("email-token-12345678901234567890");
    expect(window.location.hash).toBe("#/auth/verify-email");
  });
});
