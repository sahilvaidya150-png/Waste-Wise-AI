import { useState, type FormEvent } from "react";
import { AlertCircle, LoaderCircle, LockKeyhole } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import AuthLayout from "../layouts/AuthLayout";

type LoginProps = {
  onNavigate?: (page: string) => void;
};

export default function Login({ onNavigate = () => undefined }: LoginProps) {
  const { login, error: serviceError } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (!/^[A-Za-z0-9._-]{3,64}$/.test(username.trim())) {
      setFormError("Enter a username containing 3–64 letters, numbers, dots, underscores, or hyphens.");
      return;
    }
    if (!password || password.length > 128) {
      setFormError("Enter your password (maximum 128 characters).");
      return;
    }
    setLoading(true);
    try {
      await login(username.trim(), password);
    } catch (requestError) {
      setFormError(
        requestError instanceof Error
          ? requestError.message
          : "Sign-in failed. Check your credentials and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout>
        <p className="eyebrow">WASTEWISE AI</p>
        <h1>Welcome back</h1>
        <p className="login-intro">Sign in to access your protected food inventory workspace.</p>
        {serviceError && <div className="inline-alert login-alert" role="alert"><AlertCircle size={18} /><p>{serviceError}</p></div>}
        <form className="login-form" onSubmit={(event) => void submit(event)} noValidate>
          <label className="field"><span>Username</span><input autoComplete="username" autoCapitalize="none" maxLength={64} required value={username} onChange={(event) => setUsername(event.target.value)} /></label>
          <label className="field"><span>Password</span><input type="password" autoComplete="current-password" maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          {formError && <div className="inline-alert login-alert" role="alert"><AlertCircle size={18} /><p>{formError}</p></div>}
          <button className="button button-primary login-return" type="submit" disabled={loading}>
            {loading ? <LoaderCircle size={16} className="spin" /> : <LockKeyhole size={16} />}
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <small>Sessions expire after the configured security timeout. Never share your password.</small>
        <nav className="auth-links" aria-label="Account help">
          <button type="button" onClick={() => onNavigate("forgot-password")}>Forgot password?</button>
          <button type="button" onClick={() => onNavigate("forgot-username")}>Forgot username?</button>
        </nav>
        <div className="auth-signup-prompt">
          <span>New to WasteWise AI?</span>
          <button type="button" onClick={() => onNavigate("register")}>Create an account</button>
        </div>
    </AuthLayout>
  );
}