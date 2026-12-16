import { useState, type FormEvent } from "react";
import { AlertCircle, LoaderCircle, LockKeyhole } from "lucide-react";
import AuthLayout from "../layouts/AuthLayout";
import { completePasswordReset } from "../services/auth";

type ResetPasswordProps = {
  token: string | null;
  onNavigate: (page: string) => void;
};

export default function ResetPassword({ token, onNavigate }: ResetPasswordProps) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!token) {
      setError("This reset link is missing its token. Request a new link.");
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
      await completePasswordReset(token, password);
      setComplete(true);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Your password could not be updated. Request a new link and retry.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout>
      <p className="eyebrow">SECURE ACCOUNT ACCESS</p>
      <h1>Choose a new password</h1>
      <p className="login-intro">Create a new password to secure your WasteWise AI account.</p>
      {complete ? (
        <div className="auth-success" role="status">
          <strong>Password updated</strong>
          <p>Your password has been changed and existing sessions were signed out.</p>
          <button className="button button-primary login-return" onClick={() => onNavigate("login")}>Return to sign in</button>
        </div>
      ) : (
        <form className="login-form auth-form" onSubmit={(event) => void submit(event)} noValidate>
          <label className="field">
            <span>New password</span>
            <input type="password" aria-label="New password" autoComplete="new-password" maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} />
            <small>Use 12–128 characters.</small>
          </label>
          <label className="field">
            <span>Confirm new password</span>
            <input type="password" autoComplete="new-password" maxLength={128} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
          </label>
          {error && <div className="inline-alert login-alert" role="alert"><AlertCircle size={18} /><p>{error}</p></div>}
          <button className="button button-primary login-return" type="submit" disabled={loading || !token}>
            {loading ? <LoaderCircle size={16} className="spin" /> : <LockKeyhole size={16} />}
            {loading ? "Updating password…" : "Update password"}
          </button>
          {!token && <button className="auth-secondary-link" type="button" onClick={() => onNavigate("forgot-password")}>Request a new reset link</button>}
        </form>
      )}
    </AuthLayout>
  );
}
