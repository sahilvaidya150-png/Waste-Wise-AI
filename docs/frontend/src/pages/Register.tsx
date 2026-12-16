import { useState, type FormEvent } from "react";
import { AlertCircle, LoaderCircle, UserPlus } from "lucide-react";
import AuthLayout from "../layouts/AuthLayout";
import { registerAccount } from "../services/auth";

type RegisterProps = { onNavigate: (page: string) => void };

export default function Register({ onNavigate }: RegisterProps) {
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (fullName.trim().length < 1 || fullName.trim().length > 150) {
      setError("Enter your full name (maximum 150 characters).");
      return;
    }
    if (!/^[A-Za-z0-9._-]{3,64}$/.test(username.trim())) {
      setError("Username must be 3–64 letters, numbers, dots, underscores, or hyphens.");
      return;
    }
    if (!/^[^@\s]{1,64}@[^@\s.]+(?:\.[^@\s.]+)+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 12 || password.length > 128) {
      setError("Password must contain 12–128 characters.");
      return;
    }
    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      await registerAccount({
        full_name: fullName.trim(),
        username: username.trim(),
        email: email.trim(),
        password,
      });
      setSubmitted(true);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Your account could not be created. Please retry.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout>
      <p className="eyebrow">JOIN WASTEWISE AI</p>
      <h1>Create your account</h1>
      <p className="login-intro">
        Set up a secure workspace account. Verify your email before signing in.
      </p>
      {submitted ? (
        <div className="auth-success" role="status">
          <strong>Check your inbox</strong>
          <p>
            If registration was accepted, a verification link was sent to the
            email address you entered. The link expires in 30 minutes.
          </p>
          <button className="button button-primary login-return" onClick={() => onNavigate("login")}>
            Return to sign in
          </button>
          <button className="auth-secondary-link" onClick={() => onNavigate("verify-email")}>
            Request another verification email
          </button>
        </div>
      ) : (
        <form className="login-form auth-form" onSubmit={(event) => void submit(event)} noValidate>
          <label className="field">
            <span>Full name</span>
            <input autoComplete="name" maxLength={150} required value={fullName} onChange={(event) => setFullName(event.target.value)} />
          </label>
          <label className="field">
            <span>Username</span>
            <input autoComplete="username" autoCapitalize="none" maxLength={64} required value={username} onChange={(event) => setUsername(event.target.value)} />
          </label>
          <label className="field">
            <span>Email address</span>
            <input type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className="field">
            <span>Password</span>
            <input type="password" aria-label="Password" autoComplete="new-password" maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} />
            <small>Use 12–128 characters.</small>
          </label>
          <label className="field">
            <span>Confirm password</span>
            <input type="password" autoComplete="new-password" maxLength={128} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
          </label>
          {error && <div className="inline-alert login-alert" role="alert"><AlertCircle size={18} /><p>{error}</p></div>}
          <button className="button button-primary login-return" type="submit" disabled={loading}>
            {loading ? <LoaderCircle size={16} className="spin" /> : <UserPlus size={16} />}
            {loading ? "Creating account…" : "Create account"}
          </button>
        </form>
      )}
      <div className="auth-signup-prompt">
        <span>Already have an account?</span>
        <button type="button" onClick={() => onNavigate("login")}>Sign in</button>
      </div>
    </AuthLayout>
  );
}
