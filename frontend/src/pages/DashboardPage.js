import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, CheckCircle2, Circle, Flag, Trophy } from "lucide-react";
import { TOKEN_KEY } from "./AuthPage";

const API_URL = process.env.REACT_APP_API_URL || "http://localhost:5000/api";

function DashboardPage({ user }) {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    document.title = "Team Dashboard · Odessey · Qiskit Fall Fest 2026";
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    let token = null;
    try { token = localStorage.getItem(TOKEN_KEY); } catch (_) { /* ignore */ }
    fetch(`${API_URL}/team-dashboard`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d) => { if (!cancelled) setData(d); })
      .catch(() => { if (!cancelled) setLoadError(true); });
    return () => { cancelled = true; };
  }, [user]);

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
            <ol className="leaderboard-list" data-testid="dashboard-members">
              {data.members.map((m) => (
                <li key={m.userId} className="leaderboard-row" data-testid={`dashboard-member-${m.userId}`}>
                  <span className="leaderboard-team">
                    {m.name}
                    <small>{m.role} · {m.email}</small>
                  </span>
                  <span className="leaderboard-points">{m.solves} {m.solves === 1 ? "solve" : "solves"} · {m.points} pts</span>
                </li>
              ))}
            </ol>

            <div className="leaderboard-head dashboard-section-head">
              <Flag size={18} />
              <h2>Challenges</h2>
            </div>
            {data.challenges.length === 0 && (
              <p className="leaderboard-note" data-testid="dashboard-challenges-empty">
                No challenges are open yet.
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
