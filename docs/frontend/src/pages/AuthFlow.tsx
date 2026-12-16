import { useEffect, useState } from "react";
import ForgotPassword from "./ForgotPassword";
import Login from "./Login";
import Register from "./Register";
import ResetPassword from "./ResetPassword";
import VerifyEmail from "./VerifyEmail";

type AuthPage =
  | "login"
  | "register"
  | "forgot-password"
  | "forgot-username"
  | "reset-password"
  | "verify-email";

type InitialRoute = { page: AuthPage; token: string | null };

const authPages = new Set<AuthPage>([
  "login",
  "register",
  "forgot-password",
  "forgot-username",
  "reset-password",
  "verify-email",
]);

function initialRoute(): InitialRoute {
  const [route, query = ""] = window.location.hash.slice(1).split("?", 2);
  const page = route.replace(/^\/auth\//, "") as AuthPage;
  const token = new URLSearchParams(query).get("token");
  return {
    page: authPages.has(page) ? page : "login",
    token: token && (page === "verify-email" || page === "reset-password") ? token : null,
  };
}

export default function AuthFlow() {
  const [initial] = useState(initialRoute);
  const [page, setPage] = useState(initial.page);
  const [token, setToken] = useState(initial.token);

  useEffect(() => {
    if (!initial.token) return;
    window.history.replaceState(
      null,
      document.title,
      `${window.location.pathname}${window.location.search}#/auth/${initial.page}`,
    );
  }, [initial]);

  function navigate(nextPage: string) {
    if (!authPages.has(nextPage as AuthPage)) return;
    const next = nextPage as AuthPage;
    setPage(next);
    setToken(null);
    window.history.replaceState(
      null,
      document.title,
      `${window.location.pathname}${window.location.search}#/auth/${next}`,
    );
  }

  if (page === "register") return <Register onNavigate={navigate} />;
  if (page === "forgot-password" || page === "forgot-username") {
    return (
      <ForgotPassword
        kind={page === "forgot-password" ? "password" : "username"}
        onNavigate={navigate}
      />
    );
  }
  if (page === "reset-password") {
    return <ResetPassword token={token} onNavigate={navigate} />;
  }
  if (page === "verify-email") {
    return <VerifyEmail token={token} onNavigate={navigate} />;
  }
  return <Login onNavigate={navigate} />;
}
