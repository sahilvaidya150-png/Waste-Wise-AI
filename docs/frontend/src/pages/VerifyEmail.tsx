import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, LoaderCircle, MailCheck } from "lucide-react";
import AuthLayout from "../layouts/AuthLayout";
import { requestEmailVerification, verifyEmail } from "../services/auth";

type VerifyEmailProps = {
  token: string | null;
  onNavigate: (page: string) => void;
};

export default function VerifyEmail({ token, onNavigate }: VerifyEmailProps) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    void verifyEmail(token)
      .then((response) => {
        if (active) setMessage(response.message);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "This verification link could not be used.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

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
      const response = await requestEmailVerification(email.trim());
      setMessage(response.message);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The verification request could not be completed.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout>
      <p className="eyebrow">EMAIL VERIFICATION</p>
      <h1>{token ? "Verify your email" : "Get another verification link"}</h1>
      {loading && <p className="loading-message" role="status"><LoaderCircle size={17} className="spin" /> Verifying your email address…</p>}
      {error && <div className="inline-alert login-alert" role="alert"><AlertCircle size={18} /><p>{error}</p></div>}
      {message && <div className="auth-success" role="status"><strong>{message}</strong></div>}
      {!token && (
        <>
          <p className="login-intro">
            Enter the email address used when you registered. We’ll send a new
            link if the account is eligible.
          </p>
          <form className="login-form auth-form" onSubmit={(event) => void submit(event)} noValidate>
            <label className="field">
              <span>Email address</span>
              <input type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} />
            </label>
            <button className="button button-primary login-return" type="submit" disabled={loading}>
              {loading ? <LoaderCircle size={16} className="spin" /> : <MailCheck size={16} />}
              {loading ? "Sending…" : "Send verification email"}
            </button>
          </form>
        </>
      )}
      <nav className="auth-links auth-links-stack" aria-label="Sign-in options">
        <button type="button" onClick={() => onNavigate("login")}>Back to sign in</button>
        {!token && <button type="button" onClick={() => onNavigate("register")}>Create an account</button>}
      </nav>
    </AuthLayout>
  );
}
