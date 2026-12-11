import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";

const API_URL = (process.env.REACT_APP_API_URL || "http://localhost:5000/api").replace(/\/+$/, "");
export const TOKEN_KEY = "qff_auth_token";
export const USER_KEY = "qff_auth_user";

export function saveAuth(token, user) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch (_) { /* storage unavailable (privacy mode) — session will not persist */ }
}

export function clearAuth() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch (_) { /* ignore */ }
}

export function storedAuth() {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const raw = localStorage.getItem(USER_KEY);
    return token && raw ? { token, user: JSON.parse(raw) } : null;
  } catch (_) {
    return null;
  }
}

// mode: "login" | "signup"
function AuthPage({ mode = "login", onAuth }) {
  const isSignup = mode === "signup";
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [status, setStatus] = useState("idle"); // idle | submitting | error
  const [message, setMessage] = useState("");

  // Optional return path (e.g. /register sends guests here first)
  const nextParam = new URLSearchParams(window.location.search).get("next");
  const destination =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/odessey";
  const switchHref = `${isSignup ? "/login" : "/signup"}${destination !== "/odessey" ? `?next=${encodeURIComponent(destination)}` : ""}`;

  useEffect(() => {
    document.title = `${isSignup ? "Sign up" : "Log in"} · Qiskit Fall Fest 2026`;
    window.scrollTo(0, 0);
  }, [isSignup]);

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus("submitting");
    setMessage("");
    try {
      const res = await fetch(`${API_URL}/auth/${isSignup ? "signup" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isSignup ? form : { email: form.email, password: form.password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        setStatus("error");
        setMessage(data.error || `${isSignup ? "Sign up" : "Log in"} failed (${res.status}). Please try again.`);
        return;
      }
      saveAuth(data.token, data.user);
      if (onAuth) onAuth(data.user);
      window.location.href = destination;
    } catch (err) {
      setStatus("error");
      setMessage("Could not reach the server. Please make sure the backend is running, then try again.");
    }
  };

  return (
    <main id="top" className="register-page" data-testid="auth-page">
      <div className="register-shell">
        <a className="odessey-back" href="/" data-testid="auth-back-link">
          <ArrowLeft size={16} /> Back to festival
        </a>
        <div className="section-kicker register-kicker">{isSignup ? "08" : "09"} <span>{isSignup ? "SIGN UP" : "LOG IN"}</span></div>
        <h1 className="register-title" data-testid="auth-heading">{isSignup ? "Create your account" : "Welcome back"}</h1>
        <p className="register-intro">
          {isSignup
            ? "Sign up as an individual participant to view Odessey challenges and submit flags. If you already registered with a team using this email, signing up here links this account to your team."
            : "Log in to view Odessey challenges and submit flags. Points feed your team's leaderboard standing."}
        </p>

        <form className="register-form" onSubmit={handleSubmit} data-testid="auth-form" noValidate>
          {isSignup && (
            <div className="register-grid auth-name-grid">
              <label className="register-field register-field-wide">
                <span>Full name *</span>
                <input
                  required value={form.name}
                  onChange={(e) => setField("name", e.target.value)}
                  placeholder="e.g. Ada Lovelace"
                  autoComplete="name"
                  data-testid="auth-name"
                />
              </label>
            </div>
          )}
          <div className="register-grid">
            <label className="register-field">
              <span>Email *</span>
              <input
                required type="email" value={form.email}
                onChange={(e) => setField("email", e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                data-testid="auth-email"
              />
            </label>
            <label className="register-field">
              <span>Password *</span>
              <input
                required type="password" value={form.password}
                onChange={(e) => setField("password", e.target.value)}
                placeholder={isSignup ? "At least 8 characters" : "Your password"}
                autoComplete={isSignup ? "new-password" : "current-password"}
                data-testid="auth-password"
              />
            </label>
          </div>

          {status === "error" && (
            <p className="register-error" role="alert" data-testid="auth-error">{message}</p>
          )}

          <div className="register-actions">
            <button
              type="submit" className="button button-primary register-submit"
              disabled={status === "submitting"} data-testid="auth-submit"
            >
              {status === "submitting"
                ? (isSignup ? "Creating account…" : "Logging in…")
                : (<>{isSignup ? "Sign up" : "Log in"} <ArrowUpRight size={17} /></>)}
            </button>
          </div>

          <p className="register-note auth-switch" data-testid="auth-switch">
            {isSignup ? (
              <>Already have an account? <a href={switchHref} data-testid="auth-switch-link">Log in</a></>
            ) : (
              <>New to Odessey? <a href={switchHref} data-testid="auth-switch-link">Create an account</a></>
            )}
          </p>
        </form>
      </div>
    </main>
  );
}

export default AuthPage;
