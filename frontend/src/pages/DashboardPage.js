import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, CheckCircle2, Circle, Flag, Trash2, Trophy } from "lucide-react";
import { TOKEN_KEY } from "./AuthPage";

const API_URL = (process.env.REACT_APP_API_URL || "http://localhost:5000/api").replace(/\/+$/, "");

function DashboardPage({ user }) {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [confirmingUserId, setConfirmingUserId] = useState(null);
  const [removingUserId, setRemovingUserId] = useState(null);
  const [removeError, setRemoveError] = useState("");
  const [removeSuccess, setRemoveSuccess] = useState("");
  const [filesByChallenge, setFilesByChallenge] = useState({});
  const [fileError, setFileError] = useState("");

  useEffect(() => {
    document.title = "Team Dashboard · Odessey · Qiskit Fall Fest 2026";
    window.scrollTo(0, 0);
  }, []);

  const loadDashboard = useCallback(async () => {
    let token = null;
    try { token = localStorage.getItem(TOKEN_KEY); } catch (_) { /* ignore */ }
    const r = await fetch(`${API_URL}/team-dashboard`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = await r.json();
    setData(d);
    setLoadError(false);
    return d;
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    loadDashboard().catch(() => { if (!cancelled) setLoadError(true); });
    return () => { cancelled = true; };
  }, [user, loadDashboard]);

  const authHeaders = () => {
    let token = null;
    try { token = localStorage.getItem(TOKEN_KEY); } catch (_) { /* ignore */ }
    return { ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  };

  // Attachment lists for the open challenges (server only lists them while
  // a challenge is open; answer files are never included).
  const dashboardChallenges = data?.challenges || [];
  useEffect(() => {
    if (!dashboardChallenges.length) return;
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        dashboardChallenges.map(async (c) => {
          try {
            const res = await fetch(`${API_URL}/challenges/${c.id}/files`, { headers: authHeaders() });
            if (!res.ok) return null;
            const d = await res.json();
            return [c.id, Array.isArray(d.files) ? d.files : []];
          } catch (_) {
            return null;
          }
        })
      );
      if (cancelled) return;
      const map = {};
      for (const e of entries) if (e) map[e[0]] = e[1];
      setFilesByChallenge(map);
    })();
    return () => {
      cancelled = true;
    };
  }, [data]);

  // Files need the auth header, so fetch as a blob instead of a plain link.
  const downloadFile = async (challenge, fileName) => {
    setFileError("");
    try {
      const res = await fetch(`${API_URL}/challenges/${challenge.id}/files/${encodeURIComponent(fileName)}`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (_) {
      setFileError("Could not download that file. Please try again.");
    }
  };

  const currentUserId = data?.currentUserId || data?.user?.userId || user?.userId || null;
  const canRemoveMembers = Boolean(
    data?.canRemoveMembers ??
    data?.isCaptain ??
    (data?.user ? data.user.role === "captain" : user?.role === "captain")
  );

  const handleRemoveMember = async (member) => {
    setRemovingUserId(member.userId);
    setRemoveError("");
    setRemoveSuccess("");
    try {
      let token = null;
      try { token = localStorage.getItem(TOKEN_KEY); } catch (_) { /* ignore */ }
      const res = await fetch(`${API_URL}/team-dashboard/members/${encodeURIComponent(member.userId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || `Could not remove member (${res.status}).`);
      setConfirmingUserId(null);
      setRemoveSuccess(payload.message || `${member.name} removed from the team.`);
      await loadDashboard();
    } catch (err) {
      setRemoveError(err.message || "Could not remove member. Please try again.");
    } finally {
      setRemovingUserId(null);
    }
  };

  return (
    <main id="top" className="register-page" data-testid="team-dashboard-page">
      <div className="register-shell dashboard-shell">
        <a className="odessey-back" href="/odessey" data-testid="dashboard-back-link">
          <ArrowLeft size={16} /> Back to Odessey
        </a>
        <div className="section-kicker register-kicker">10 <span>TEAM DASHBOARD</span></div>

        {!user && (
          <div data-testid="dashboard-login-prompt">
            <h1 className="register-title" data-testid="dashboard-heading">Log in to see your team</h1>
            <p className="register-intro">
              Your team dashboard — solved challenges, who solved them, member contributions, and standings — is available once you log in.
            </p>
            <div className="hero-actions">
              <a className="button button-primary" href="/login" data-testid="dashboard-login-button">
                Log in <ArrowUpRight size={17} />
              </a>
              <a className="button button-ghost" href="/signup" data-testid="dashboard-signup-button">
                Sign up <ArrowUpRight size={17} />
              </a>
            </div>
          </div>
        )}

        {user && data === null && !loadError && (
          <p className="leaderboard-note" data-testid="dashboard-loading">Loading your team dashboard…</p>
        )}
        {user && loadError && (
          <p className="leaderboard-note" data-testid="dashboard-error">
            Dashboard is unavailable right now. Please log in again or try once the scoring server is online.
          </p>
        )}

        {user && data && !data.team && (
          <div data-testid="dashboard-no-team">
            <h1 className="register-title" data-testid="dashboard-heading">No team linked yet</h1>
            <p className="register-intro">
              You are logged in as <b>{user.name}</b>, but this account is not part of a registered team yet.
              Register a team (up to 4 including the captain), or sign up with the email your team registered with so your account links automatically.
            </p>
            <div className="hero-actions">
              <a className="button button-primary" href="/register" data-testid="dashboard-register-team-button">
                Register your team <ArrowUpRight size={17} />
              </a>
              <a className="button button-ghost" href="/odessey" data-testid="dashboard-odessey-button">
                Back to Odessey <ArrowUpRight size={17} />
              </a>
            </div>
          </div>
        )}

        {user && data && data.team && (
          <>
            <h1 className="register-title" data-testid="dashboard-heading">
              {data.team.name}
            </h1>
            <p className="register-intro" data-testid="dashboard-team-meta">
              Team dashboard · {data.team.memberCount} {data.team.memberCount === 1 ? "member" : "members"}
              {data.team.registrationId ? <> · Registration <b>{data.team.registrationId}</b></> : null}
              {" "}· Logged in as <b>{user.name}</b>
            </p>

            <div className="dashboard-stats" data-testid="dashboard-stats">
              <div className="dashboard-stat">
                <span>Total points</span>
                <strong data-testid="dashboard-stat-points">{data.stats.totalPoints}</strong>
              </div>
              <div className="dashboard-stat">
                <span>Rank</span>
                <strong data-testid="dashboard-stat-rank">{data.rank ? `#${data.rank}` : "—"}</strong>
              </div>
              <div className="dashboard-stat">
                <span>Solved</span>
                <strong data-testid="dashboard-stat-solved">{data.stats.solvedCount} / {data.stats.totalChallenges}</strong>
              </div>
              <div className="dashboard-stat">
                <span>Completion</span>
                <strong data-testid="dashboard-stat-completion">{data.stats.completionPercent}%</strong>
              </div>
              <div className="dashboard-stat">
                <span>First bloods</span>
                <strong data-testid="dashboard-stat-first-bloods">{data.stats.firstBloods}</strong>
              </div>
            </div>

            <div className="leaderboard-head dashboard-section-head">
              <Trophy size={18} />
              <h2>Members</h2>
            </div>
            {removeSuccess && (
              <p className="dashboard-remove-success" role="status" data-testid="dashboard-remove-success">{removeSuccess}</p>
            )}
            {removeError && (
              <p className="register-error dashboard-remove-error" role="alert" data-testid="dashboard-remove-error">{removeError}</p>
            )}
            <ol className="leaderboard-list" data-testid="dashboard-members">
              {data.members.map((m) => {
                const removable = canRemoveMembers && m.role !== "captain" && m.userId !== currentUserId;
                return (
                <li key={m.userId} className="leaderboard-row" data-testid={`dashboard-member-${m.userId}`}>
                  <span className="leaderboard-team">
                    {m.name}{m.userId === currentUserId ? " (You)" : ""}
                    <small>{m.role} · {m.email}</small>
                  </span>
                  <span className="leaderboard-points">{m.solves} {m.solves === 1 ? "solve" : "solves"} · {m.points} pts</span>
                  {removable && confirmingUserId !== m.userId && (
                    <button
                      type="button"
                      className="dashboard-remove-button"
                      onClick={() => { setConfirmingUserId(m.userId); setRemoveError(""); setRemoveSuccess(""); }}
                      data-testid={`dashboard-remove-member-${m.userId}`}
                    >
                      <Trash2 size={14} /> Remove
                    </button>
                  )}
                  {removable && confirmingUserId === m.userId && (
                    <span className="dashboard-remove-confirm" data-testid={`dashboard-remove-confirm-${m.userId}`}>
                      <span>Remove {m.name}?</span>
                      <button
                        type="button"
                        className="dashboard-remove-confirm-button"
                        onClick={() => handleRemoveMember(m)}
                        disabled={removingUserId === m.userId}
                        data-testid={`dashboard-remove-confirm-button-${m.userId}`}
                      >
                        {removingUserId === m.userId ? "Removing…" : "Confirm"}
                      </button>
                      <button
                        type="button"
                        className="dashboard-remove-cancel"
                        onClick={() => setConfirmingUserId(null)}
                        disabled={removingUserId === m.userId}
                        data-testid={`dashboard-remove-cancel-${m.userId}`}
                      >
                        Cancel
                      </button>
                    </span>
                  )}
                </li>
                );
              })}
            </ol>
            {canRemoveMembers && (
              <p className="leaderboard-note dashboard-remove-note">
                As captain, you can remove a member — they become a solo participant. Points already earned for the team stay with the team.
              </p>
            )}

            <div className="leaderboard-head dashboard-section-head">
              <Flag size={18} />
              <h2>Challenges</h2>
            </div>
            {data.challenges.length === 0 && (
              <p className="leaderboard-note" data-testid="dashboard-challenges-empty">
                No challenges are open yet.
              </p>
            )}
            {fileError && (
              <p className="leaderboard-note" role="alert" data-testid="dashboard-file-error">
                {fileError}
              </p>
            )}
            <div className="dashboard-challenges" data-testid="dashboard-challenges">
              {data.challenges.map((c) => (
                <article key={c.id} className="dashboard-challenge-row" data-testid={`dashboard-challenge-${c.challengeId}`}>
                  {c.solved
                    ? <CheckCircle2 size={18} className="dashboard-solved-icon" />
                    : <Circle size={18} className="dashboard-unsolved-icon" />}
                  <div className="dashboard-challenge-main">
                    <h3>{c.title}</h3>
                    <small>
                      {c.category || c.tier} · {c.basePoints} pts
                      {c.firstBlood ? " · First blood" : ""}
                    </small>
                    {filesByChallenge[c.id] && filesByChallenge[c.id].length > 0 && (
                      <div className="challenge-files" data-testid={`dashboard-challenge-files-${c.challengeId}`}>
                        <span className="challenge-files-label">Files:</span>
                        {filesByChallenge[c.id].map((f) => (
                          <button
                            key={f.name}
                            type="button"
                            className="challenge-file-link"
                            onClick={() => downloadFile(c, f.name)}
                            data-testid={`dashboard-challenge-file-${c.challengeId}-${f.name}`}
                          >
                            {f.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {c.solved ? (
                    <p className="dashboard-challenge-status solved">
                      Solved by <b>{c.solvedByName || "Unknown"}</b> · +{c.pointsAwarded} pts
                      {c.solvedAt && <small>{new Date(c.solvedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</small>}
                    </p>
                  ) : (
                    <p className="dashboard-challenge-status">Not solved yet</p>
                  )}
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

export default DashboardPage;
