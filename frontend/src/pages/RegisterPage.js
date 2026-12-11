import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, CheckCircle2, Plus, Trash2 } from "lucide-react";

const API_URL = (process.env.REACT_APP_API_URL || "http://localhost:5000/api").replace(/\/+$/, "");
const MAX_TEAM = 4;

const emptyMember = () => ({ name: "", email: "", phone: "" });

function RegisterPage({ user }) {
  useEffect(() => {
    document.title = "Register · Qiskit Fall Fest 2026";
    window.scrollTo(0, 0);
  }, []);

  // Team registration requires a login — send guests to login first
  // (they return here afterwards via ?next=/register).
  useEffect(() => {
    if (!user) window.location.replace("/login?next=/register");
  }, [user]);

  const [form, setForm] = useState({
    teamName: "",
    captainName: user?.name || "",
    captainEmail: user?.email || "",
    captainPhone: user?.phone || "",
  });

  // Keep captain defaults in sync if the session user loads/updates after mount
  useEffect(() => {
    if (!user) return;
    setForm((f) => ({
      ...f,
      captainName: f.captainName || user.name || "",
      captainEmail: f.captainEmail || user.email || "",
      captainPhone: f.captainPhone || user.phone || "",
    }));
  }, [user]);
  const [members, setMembers] = useState([]);
  const [status, setStatus] = useState("idle"); // idle | submitting | success | error
  const [message, setMessage] = useState("");
  const [result, setResult] = useState(null);

  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const setMember = (i, key, value) =>
    setMembers((ms) => ms.map((m, idx) => (idx === i ? { ...m, [key]: value } : m)));

  const addMember = () => {
    if (members.length >= MAX_TEAM - 1) return;
    setMembers((ms) => [...ms, emptyMember()]);
  };
  const removeMember = (i) => setMembers((ms) => ms.filter((_, idx) => idx !== i));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus("submitting");
    setMessage("");
    try {
      const res = await fetch(`${API_URL}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, members }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus("error");
        setMessage(data.error || `Registration failed (${res.status}). Please try again.`);
        return;
      }
      setStatus("success");
      setResult(data);
    } catch (err) {
      setStatus("error");
      setMessage(
        "Could not reach the registration server. Please make sure the backend is running, then try again."
      );
    }
  };

  if (!user) {
    return (
      <main id="top" className="register-page" data-testid="register-page">
        <div className="register-shell">
          <p className="register-intro" data-testid="register-login-redirect">Redirecting to login…</p>
        </div>
      </main>
    );
  }

  if (status === "success" && result) {
    return (
      <main id="top" className="register-page" data-testid="register-page">
        <div className="register-shell">
          <a className="odessey-back" href="/" data-testid="register-back-link">
            <ArrowLeft size={16} /> Back to festival
          </a>
          <div className="register-success" data-testid="register-success">
            <CheckCircle2 size={44} className="register-success-icon" />
            <h1>Registration successful</h1>
            <p>{result.message}</p>
            <div className="register-success-meta">
              <span>Registration ID <b>{result.registrationId}</b></span>
              <span>Team <b>{result.teamName}</b></span>
              <span>Members <b>{result.memberCount}</b></span>
              <span>Status <b>{result.status}</b></span>
            </div>
            <p className="register-note">
              Please keep your Registration ID. See you at Amritapuri, 10th – 12th December 2026.
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main id="top" className="register-page" data-testid="register-page">
      <div className="register-shell">
        <a className="odessey-back" href="/" data-testid="register-back-link">
          <ArrowLeft size={16} /> Back to festival
        </a>
        <div className="section-kicker register-kicker">07 <span>REGISTER</span></div>
        <h1 className="register-title" data-testid="register-heading">Team registration</h1>
        <p className="register-intro">
          Register your team for Qiskit Fall Fest 2026 (10th – 12th December, Amritapuri Campus).
          One registration per team — up to {MAX_TEAM} members including the captain.
        </p>

        <form className="register-form" onSubmit={handleSubmit} data-testid="register-form" noValidate>
          <h2>Team details</h2>
          <div className="register-grid">
            <label className="register-field register-field-wide">
              <span>Team name *</span>
              <input
                required value={form.teamName}
                onChange={(e) => setField("teamName", e.target.value)}
                placeholder="e.g. Superposition Squad"
                data-testid="register-team-name"
              />
            </label>
          </div>

          <h2>Captain (team lead)</h2>
          <div className="register-grid">
            <label className="register-field">
              <span>Captain name *</span>
              <input
                required value={form.captainName}
                onChange={(e) => setField("captainName", e.target.value)}
                placeholder="Full name"
                data-testid="register-captain-name"
              />
            </label>
            <label className="register-field">
              <span>Captain phone *</span>
              <input
                required type="tel" value={form.captainPhone}
                onChange={(e) => setField("captainPhone", e.target.value)}
                placeholder="+91 ..."
                data-testid="register-captain-phone"
              />
            </label>
            <label className="register-field register-field-wide">
              <span>Captain email *</span>
              <input
                required type="email" value={form.captainEmail}
                onChange={(e) => setField("captainEmail", e.target.value)}
                placeholder="you@example.com"
                data-testid="register-captain-email"
              />
            </label>
          </div>

          <h2>Team members</h2>
          {members.length === 0 && (
            <p className="register-note" data-testid="register-no-members">
              Just you (the captain)? You can register solo, or add members below.
            </p>
          )}
          {members.map((m, i) => (
            <div className="register-member-row" key={i} data-testid={`register-member-${i}`}>
              <label className="register-field">
                <span>Member {i + 1} name *</span>
                <input
                  value={m.name}
                  onChange={(e) => setMember(i, "name", e.target.value)}
                  placeholder="Full name"
                />
              </label>
              <label className="register-field">
                <span>Email *</span>
                <input
                  type="email" value={m.email}
                  onChange={(e) => setMember(i, "email", e.target.value)}
                  placeholder="you@example.com"
                />
              </label>
              <label className="register-field">
                <span>Phone</span>
                <input
                  type="tel" value={m.phone}
                  onChange={(e) => setMember(i, "phone", e.target.value)}
                  placeholder="+91 ..."
                />
              </label>
              <button
                type="button" className="register-remove"
                onClick={() => removeMember(i)} aria-label={`Remove member ${i + 1}`}
                data-testid={`register-remove-member-${i}`}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          {status === "error" && (
            <p className="register-error" role="alert" data-testid="register-error">{message}</p>
          )}

          <div className="register-actions">
            {members.length < MAX_TEAM - 1 && (
              <button type="button" className="button register-add" onClick={addMember} data-testid="register-add-member">
                <Plus size={16} /> Add member
              </button>
            )}
            <button
              type="submit" className="button button-primary register-submit"
              disabled={status === "submitting"} data-testid="register-submit"
            >
              {status === "submitting" ? "Registering…" : (<>Register team <ArrowUpRight size={17} /></>)}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}

export default RegisterPage;
