import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, ExternalLink, Info, LoaderCircle, MailCheck, Settings as SettingsIcon } from "lucide-react";
import { API_BASE_URL } from "../services/api";
import {
  getAccountProfile,
  requestAccountEmailVerification,
  type AccountProfile,
} from "../services/auth";

export default function Settings() {
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function loadProfile() {
    setLoading(true);
    setError(null);
    try {
      const result = await getAccountProfile();
      setProfile(result);
      setEmail(result.email ?? "");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Account details could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProfile();
  }, []);

  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (!/^[^@\s]{1,64}@[^@\s.]+(?:\.[^@\s.]+)+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    setSaving(true);
    try {
      const response = await requestAccountEmailVerification(email.trim());
      setMessage(response.message);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The verification email could not be requested.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="workspace-page" aria-labelledby="settings-title">
      <header className="workspace-heading">
        <p className="eyebrow">WORKSPACE CONFIGURATION</p>
        <div className="workspace-title-row"><div><h1 id="settings-title">Settings</h1><p className="workspace-intro">Manage account recovery details and review this workspace configuration.</p></div></div>
      </header>
      <section className="workspace-panel settings-panel" aria-labelledby="account-email-title">
        <div className="metrics-section-heading"><span className="workspace-icon icon-green"><MailCheck size={19} /></span><div><h2 id="account-email-title">Account recovery email</h2><p>Verify an email address so you can recover your account securely.</p></div></div>
        {loading ? (
          <p className="data-state" role="status"><LoaderCircle size={17} className="spin" /> Loading account details…</p>
        ) : (
          <>
            {profile?.full_name && <p className="account-profile-name">{profile.full_name}</p>}
            {profile?.email_verified ? (
              <p className="verified-email"><MailCheck size={17} /> {profile.email} <span>Verified</span></p>
            ) : (
              <form className="account-email-form" onSubmit={(event) => void submitEmail(event)} noValidate>
                <label className="field">
                  <span>{profile?.email ? "Email address awaiting verification" : "Email address"}</span>
                  <input type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} />
                </label>
                {profile?.email && <p className="data-note">This address cannot be changed until verification is complete.</p>}
                <button className="button button-primary" type="submit" disabled={saving}>
                  {saving ? <LoaderCircle size={16} className="spin" /> : <MailCheck size={16} />}
                  {saving ? "Sending…" : profile?.email ? "Resend verification" : "Verify email"}
                </button>
              </form>
            )}
            {error && <div className="inline-alert" role="alert"><AlertCircle size={18} /><p>{error}</p><button className="text-button" onClick={() => void loadProfile()}>Retry</button></div>}
            {message && <p className="data-note" role="status">{message}</p>}
          </>
        )}
      </section>
      <section className="workspace-panel settings-panel">
        <div className="metrics-section-heading"><span className="workspace-icon icon-green"><SettingsIcon size={19} /></span><div><h2>Connected services</h2><p>These values reflect the current frontend configuration.</p></div></div>
        <dl className="settings-list">
          <div><dt>Backend API</dt><dd><code>{API_BASE_URL}</code></dd></div>
          <div><dt>Operational database</dt><dd>MySQL via FastAPI · frontend access is read/write through existing API endpoints</dd></div>
          <div><dt>CSV datasets</dt><dd>Served separately by the dataset API; they are not imported into MySQL</dd></div>
          <div><dt>Preferences</dt><dd>No user preferences are currently persisted</dd></div>
        </dl>
        <a className="button button-outline" href={`${API_BASE_URL}/docs`} target="_blank" rel="noreferrer">Open API documentation <ExternalLink size={15} /></a>
        <div className="inline-alert settings-notice"><Info size={18} /><p>Account recovery requires verified email and configured backend email delivery. Keep the application behind HTTPS and trusted network access.</p></div>
      </section>
    </section>
  );
}
