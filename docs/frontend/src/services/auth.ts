import { requestJson } from "./api";

export type AuthMessage = { message: string };

export type AccountProfile = {
  full_name: string | null;
  email: string | null;
  email_verified: boolean;
};

export type RegistrationRequest = {
  full_name: string;
  username: string;
  email: string;
  password: string;
};

export function registerAccount(payload: RegistrationRequest): Promise<AuthMessage> {
  return requestJson<AuthMessage>("/api/v1/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function verifyEmail(token: string): Promise<AuthMessage> {
  return requestJson<AuthMessage>("/api/v1/auth/email-verification/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
}

export function requestEmailVerification(email: string): Promise<AuthMessage> {
  return requestJson<AuthMessage>("/api/v1/auth/email-verification/request", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
}

export function requestPasswordReset(email: string): Promise<AuthMessage> {
  return requestJson<AuthMessage>("/api/v1/auth/password-reset/request", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
}

export function completePasswordReset(
  token: string,
  password: string,
): Promise<AuthMessage> {
  return requestJson<AuthMessage>("/api/v1/auth/password-reset/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, password }),
  });
}

export function requestUsernameRecovery(email: string): Promise<AuthMessage> {
  return requestJson<AuthMessage>("/api/v1/auth/username-recovery/request", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
}

export function getAccountProfile(): Promise<AccountProfile> {
  return requestJson<AccountProfile>("/api/v1/auth/account");
}

export function requestAccountEmailVerification(
  email: string,
): Promise<AuthMessage> {
  return requestJson<AuthMessage>("/api/v1/auth/account/email-verification", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
}
