import { useState, type FormEvent } from "react";
import { AlertCircle, LoaderCircle, Mail } from "lucide-react";
import AuthLayout from "../layouts/AuthLayout";
import { requestPasswordReset, requestUsernameRecovery } from "../services/auth";

type ForgotPasswordProps = {
  kind: "password" | "username";
  onNavigate: (page: string) => void;
};

export default function ForgotPassword({ kind, onNavigate }: ForgotPasswordProps) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const title = kind === "password" ? "Reset your password" : "Recover your username";
  const description = kind === "password"
    ? "Enter the verified email address on your account. We’ll send a one-time reset link if it’s eligible."
    : "Enter your verified email address. We’ll send your username to that mailbox if it’s eligible.";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (!/^[^@\s]{1,64}@[^@\s.]+(?:\.[^@\s.]+)+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    setLoading(true);
    try {
      const response = kind === "password"
        ? await requestPasswordReset(email.trim())
        : await requestUsernameRecovery(email.trim());
      setMessage(response.message);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The request could not be completed. Please retry.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout>
      <p className="eyebrow">ACCOUNT RECOVERY</p>
      <h1>{title}</h1>
      <p className="login-intro">{description}</p>
      {message && <div className="auth-success" role="status"><p>{message}</p></div>}
      <form className="login-form auth-form" onSubmit={(event) => void submit(event)} noValidate>
        <label className="field">
          <span>Registered email address</span>
          <input type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        {error && <div className="inline-alert login-alert" role="alert"><AlertCircle size={18} /><p>{error}</p></div>}
        <button className="button button-primary login-return" type="submit" disabled={loading}>
          {loading ? <LoaderCircle size={16} className="spin" /> : <Mail size={16} />}
          {loading ? "Sending request…" : kind === "password" ? "Send reset link" : "Email my username"}
        </button>
      </form>
      <nav className="auth-links auth-links-stack" aria-label="Other account options">
        {kind === "password"
          ? <button type="button" onClick={() => onNavigate("forgot-username")}>Forgot username instead?</button>
          : <button type="button" onClick={() => onNavigate("forgot-password")}>Forgot password instead?</button>}
        <button type="button" onClick={() => onNavigate("login")}>Back to sign in</button>
      </nav>
    </AuthLayout>
  );
}
