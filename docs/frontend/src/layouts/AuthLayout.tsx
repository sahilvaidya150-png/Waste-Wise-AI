import type { ReactNode } from "react";
import { Leaf } from "lucide-react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="login-page auth-page">
      <div
        className="login-photo"
        role="img"
        aria-label="Fresh vegetables prepared for a meal"
      />
      <section className="login-card">
        <div className="auth-brand">
          <span className="login-brand-mark"><Leaf size={22} /></span>
          <span className="auth-brand-name">WasteWise<span>-AI</span></span>
        </div>
        {children}
        <small>
          Food photograph licensed under the{" "}
          <a href="https://unsplash.com/license" target="_blank" rel="noreferrer">
            Unsplash License
          </a>.
        </small>
      </section>
    </div>
  );
}