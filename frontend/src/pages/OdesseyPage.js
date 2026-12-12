import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowUpRight, CalendarDays, CheckCircle2, Flag, Trophy } from "lucide-react";
import { TOKEN_KEY } from "./AuthPage";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const API_URL = (process.env.REACT_APP_API_URL || "http://localhost:5000/api").replace(/\/+$/, "");

// Rank 1 uses the site accent; the rest stay clearly distinct on the dark theme.
const SERIES_COLOURS = [
  "#ff4d4d",
  "#7dd3fc",
  "#facc15",
  "#4ade80",
  "#f0abfc",
  "#a5b4fc",
  "#fdba74",
  "#67e8f9",
  "#fda4af",
  "#e5e7eb",
];

function formatAxisTime(t, spanMs) {
  const d = new Date(t);
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (spanMs > 24 * 60 * 60 * 1000) {
    return `${d.toLocaleDateString([], { month: "short", day: "numeric" })} ${time}`;
  }
  return time;
}

// Build one row per distinct event time; each team's value is carried
// forward from its last solve (points are cumulative, so step lines).
function buildChartData(teams) {
  const timestamps = [
    ...new Set(
      teams.flatMap((team) => team.events.map((e) => new Date(e.occurredAt).getTime()))
    ),
  ].sort((a, b) => a - b);
  if (!timestamps.length) return [];

  const carriedAt = (team, t) => {
    let total = 0;
    for (const e of team.events) {
      if (new Date(e.occurredAt).getTime() <= t) total = e.totalPoints;
      else break;
    }
    return total;
  };
  const rowAt = (t) =>
    teams.reduce((row, team) => ({ ...row, [team.teamId]: carriedAt(team, t) }), { t });

  const rows = [{ t: timestamps[0] - 1000, ...Object.fromEntries(teams.map((team) => [team.teamId, 0])) }];
  timestamps.forEach((t) => rows.push(rowAt(t)));

  const now = Date.now();
  const last = timestamps[timestamps.length - 1];
  if (now > last + 60000) rows.push({ ...rowAt(last), t: now });
  return rows;
}

function ChartTooltip({ active, payload, label, spanMs }) {
  if (!active || !payload || !payload.length) return null;
  const sorted = [...payload].sort((a, b) => b.value - a.value);
  return (
    <div className="points-tooltip">
      <p className="points-tooltip-time">{formatAxisTime(label, spanMs)}</p>
      {sorted.map((entry) => (
        <p key={entry.dataKey} className="points-tooltip-row">
          <span className="points-tooltip-dot" style={{ background: entry.color }} />
          <span className="points-tooltip-name">{entry.name}</span>
          <b>{entry.value} pts</b>
        </p>
      ))}
    </div>
  );
}

function PointsVsTime({ teams }) {
  const chartData = useMemo(() => buildChartData(teams), [teams]);
  const spanMs = chartData.length
    ? chartData[chartData.length - 1].t - chartData[0].t
    : 0;

  return (
    <div data-testid="points-graph-chart">
      <ResponsiveContainer width="100%" height={320}>
        <LineChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="#262a31" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={["dataMin", "dataMax"]}
            tickCount={6}
            tickFormatter={(t) => formatAxisTime(t, spanMs)}
            tick={{ fill: "#969ba3", fontSize: 11, fontFamily: "'DM Mono', monospace" }}
            axisLine={{ stroke: "#2a2e35" }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            width={44}
            tick={{ fill: "#969ba3", fontSize: 11, fontFamily: "'DM Mono', monospace" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            content={<ChartTooltip spanMs={spanMs} />}
            cursor={{ stroke: "#454b54", strokeDasharray: "4 4" }}
          />
          <Legend
            wrapperStyle={{ fontFamily: "'DM Mono', monospace", fontSize: 11 }}
            formatter={(value) => <span style={{ color: "#cfd3d9" }}>{value}</span>}
          />
          {teams.map((team, i) => (
            <Line
              key={team.teamId}
              dataKey={team.teamId}
              name={team.teamName}
              type="stepAfter"
              stroke={SERIES_COLOURS[i % SERIES_COLOURS.length]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function ChallengesBoard({ user, onSolved }) {
  const [challenges, setChallenges] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [flags, setFlags] = useState({});
  const [feedback, setFeedback] = useState({});
  const [submittingId, setSubmittingId] = useState(null);
  const [filesByChallenge, setFilesByChallenge] = useState({});

  const authHeaders = () => {
    let token = null;
    try { token = localStorage.getItem(TOKEN_KEY); } catch (_) { /* ignore */ }
    return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/challenges`, { headers: authHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setChallenges(Array.isArray(data.challenges) ? data.challenges : []);
      setLoadError(false);
    } catch (_) {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  // Attachment lists for the open challenges (server only lists them while
  // a challenge is open; answer files are never included).
  useEffect(() => {
    if (!challenges || !challenges.length) return;
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        challenges.map(async (c) => {
          try {
            const res = await fetch(`${API_URL}/challenges/${c.id}/files`, { headers: authHeaders() });
            if (!res.ok) return null;
            const data = await res.json();
            return [c.id, Array.isArray(data.files) ? data.files : []];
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challenges]);

  // Files need the auth header, so fetch as a blob instead of a plain link.
  const downloadFile = async (challenge, fileName) => {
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
      setFeedback((f) => ({
        ...f,
        [challenge.id]: { type: "error", text: "Could not download that file. Please try again." },
      }));
    }
  };

  const handleSubmit = async (e, challenge) => {
    e.preventDefault();
    const flag = (flags[challenge.id] || "").trim();
    if (!flag) return;
    setSubmittingId(challenge.id);
    setFeedback((f) => ({ ...f, [challenge.id]: null }));
    try {
      const res = await fetch(`${API_URL}/challenges/${challenge.id}/submit`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ flag }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.correct) {
        setFeedback((f) => ({
          ...f,
          [challenge.id]: { type: "success", text: `${data.message || "Correct flag!"} +${data.pointsAwarded} pts` },
        }));
        setFlags((prev) => ({ ...prev, [challenge.id]: "" }));
        setChallenges((cs) =>
          (cs || []).map((c) => (c.id === challenge.id ? { ...c, solved: true, pointsAwarded: data.pointsAwarded } : c))
        );
        if (onSolved) onSolved();
      } else {
        setFeedback((f) => ({
          ...f,
          [challenge.id]: { type: "error", text: data.error || "Incorrect flag. Try again." },
        }));
      }
    } catch (_) {
      setFeedback((f) => ({
        ...f,
        [challenge.id]: { type: "error", text: "Could not reach the server. Please try again." },
      }));
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <section className="challenges-section" id="challenges" data-testid="challenges-section">
      <div className="leaderboard-head">
        <Flag size={18} />
        <h2 data-testid="challenges-heading">Challenges</h2>
      </div>
      {!user && (
        <div data-testid="challenges-login-prompt">
          <p className="leaderboard-note">
            Log in or sign up to view the challenges and submit flags. Your points will count toward your team on the leaderboard.
          </p>
          <div className="hero-actions challenges-login-actions">
            <a className="button button-primary" href="/login" data-testid="challenges-login-button">
              Log in <ArrowUpRight size={17} />
            </a>
            <a className="button button-ghost" href="/signup" data-testid="challenges-signup-button">
              Sign up <ArrowUpRight size={17} />
            </a>
          </div>
        </div>
      )}
      {user && (
        <>
          {!user.teamId && (
            <p className="leaderboard-note challenges-team-note" data-testid="challenges-team-note">
              You are not linked to a team yet, so solves are tracked on your account. Sign up with the email you registered with your team to link them.
            </p>
          )}
          {challenges === null && !loadError && (
            <p className="leaderboard-note" data-testid="challenges-loading">Loading challenges…</p>
          )}
          {loadError && (
            <p className="leaderboard-note" data-testid="challenges-error">
              Challenges are unavailable right now. Please log in again or try once the scoring server is online.
            </p>
          )}
          {challenges !== null && challenges.length === 0 && (
            <p className="leaderboard-note" data-testid="challenges-empty">
              No challenges are open yet. Come back when Odessey launches.
            </p>
          )}
          {challenges !== null && challenges.length > 0 && (
            <div className="challenge-grid" data-testid="challenge-list">
              {challenges.map((c) => {
                const fb = feedback[c.id];
                return (
                  <article key={c.id} className="challenge-card" data-testid={`challenge-card-${c.challengeId}`}>
                    <div className="challenge-card-top">
                      <span className="challenge-badge">{c.category || c.tier}</span>
                      <span className="challenge-tier">{c.tier}</span>
                      <span className="challenge-points">{c.basePoints} pts</span>
                    </div>
                    <h3>{c.title}</h3>
                    <p className="challenge-desc">{c.description}</p>
                    {filesByChallenge[c.id] && filesByChallenge[c.id].length > 0 && (
                      <div className="challenge-files" data-testid={`challenge-files-${c.challengeId}`}>
                        <span className="challenge-files-label">Files:</span>
                        {filesByChallenge[c.id].map((f) => (
                          <button
                            key={f.name}
                            type="button"
                            className="challenge-file-link"
                            onClick={() => downloadFile(c, f.name)}
                            data-testid={`challenge-file-${c.challengeId}-${f.name}`}
                          >
                            {f.name}
                          </button>
                        ))}
                      </div>
                    )}
                    {c.solved ? (
                      <p className="challenge-solved" data-testid={`challenge-solved-${c.challengeId}`}>
                        <CheckCircle2 size={16} /> Solved · +{c.pointsAwarded} pts
                      </p>
                    ) : (
                      <form className="challenge-form" onSubmit={(e) => handleSubmit(e, c)}>
                        <input
                          value={flags[c.id] || ""}
                          onChange={(e) => setFlags((prev) => ({ ...prev, [c.id]: e.target.value }))}
                          placeholder="QFF{...}"
                          aria-label={`Flag for ${c.title}`}
                          data-testid={`challenge-flag-${c.challengeId}`}
                        />
                        <button
                          type="submit" className="button button-primary challenge-submit"
                          disabled={submittingId === c.id} data-testid={`challenge-submit-${c.challengeId}`}
                        >
                          {submittingId === c.id ? "Submitting…" : "Submit flag"}
                        </button>
                      </form>
                    )}
                    {fb && (
                      <p
                        className={fb.type === "success" ? "challenge-feedback success" : "challenge-feedback error"}
                        role="alert" data-testid={`challenge-feedback-${c.challengeId}`}
                      >
                        {fb.text}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function OdesseyPage({ user }) {
  const [entries, setEntries] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [history, setHistory] = useState(null);
  const [historyError, setHistoryError] = useState(false);
  const [boardMeta, setBoardMeta] = useState({ frozen: false, freezeAt: null });

  useEffect(() => {
    document.title = "Odessey · Qiskit Fall Fest 2026";
    window.scrollTo(0, 0);
  }, []);

  const reloadBoard = useCallback(() => {
    fetch(`${API_URL}/leaderboard`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => {
        setEntries(Array.isArray(data.leaderboard) ? data.leaderboard : []);
        setBoardMeta({ frozen: Boolean(data.frozen), freezeAt: data.freezeAt || null });
        setLoadError(false);
      })
      .catch(() => setLoadError(true));
    fetch(`${API_URL}/leaderboard/history?limit=10`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => { setHistory(Array.isArray(data.teams) ? data.teams : []); setHistoryError(false); })
      .catch(() => setHistoryError(true));
  }, []);

  useEffect(() => {
    reloadBoard();
  }, [reloadBoard]);
  return (
    <main id="top" className="odessey-page" data-testid="odessey-page">
      <div className="odessey-content">
        <a className="odessey-back" href="/" data-testid="odessey-back-link">
          <ArrowLeft size={16} /> Back to festival
        </a>
        <div className="section-kicker odessey-kicker">06 <span>ODESSEY</span></div>
        <h1 data-testid="odessey-heading">
          Our qubits are still in superposition.
        </h1>
        <p className="odessey-open" data-testid="odessey-open-date">
          Quantum Odessey will open on <b>December 12, 2026</b>.
        </p>
        <p className="odessey-collab" data-testid="odessey-message">
          Come back then and we&apos;ll collapse into something great.
        </p>
        <div className="odessey-meta" data-testid="odessey-meta">
          <CalendarDays size={18} />
          <span>Opens <b>12th December 2026</b> · Team-based CTF · Amritapuri Campus</span>
        </div>
        <div className="hero-actions">
          {user?.teamId ? (
            <a className="button button-primary" href="/team-dashboard" data-testid="odessey-dashboard-button">
              Team dashboard <ArrowUpRight size={17} />
            </a>
          ) : (
            <a className="button button-primary" href={user ? "/register" : "/login?next=/register"} data-testid="odessey-register-button">
              Register for Odessey <ArrowUpRight size={17} />
            </a>
          )}
          <a className="button button-ghost" href="/" data-testid="odessey-home-button">
            View festival <ArrowUpRight size={17} />
          </a>
        </div>

        <div className="leaderboard" data-testid="leaderboard">
          <div className="leaderboard-head">
            <Trophy size={18} />
            <h2 data-testid="leaderboard-heading">Leaderboard</h2>
          </div>
          {boardMeta.freezeAt && (
            <p className="leaderboard-note leaderboard-freeze-note" data-testid={boardMeta.frozen ? "leaderboard-frozen-note" : "leaderboard-freeze-scheduled-note"}>
              {boardMeta.frozen ? (
                <>Standings frozen at <b>{new Date(boardMeta.freezeAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</b> — keep solving! Final results will be revealed when Odessey closes.</>
              ) : (
                <>The leaderboard freezes at <b>{new Date(boardMeta.freezeAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</b> — solves after that still count toward the final standings revealed at close.</>
              )}
            </p>
          )}
          <div className="leaderboard-graph" data-testid="points-graph" aria-label="Score progression graph">
            {history === null && !historyError && (
              <p className="leaderboard-note" data-testid="points-graph-loading">Loading score history…</p>
            )}
            {historyError && (
              <p className="leaderboard-note" data-testid="points-graph-error">
                Score history is unavailable right now.
              </p>
            )}
            {history !== null && history.length === 0 && (
              <p className="leaderboard-note" data-testid="points-graph-empty">
                No points scored yet. Lines will appear here as soon as the first team solves a challenge.
              </p>
            )}
            {history !== null && history.length > 0 && <PointsVsTime teams={history} />}
          </div>
          {entries === null && !loadError && (
            <p className="leaderboard-note" data-testid="leaderboard-loading">Loading standings…</p>
          )}
          {loadError && (
            <p className="leaderboard-note" data-testid="leaderboard-error">
              Standings are unavailable right now. Registered teams will appear here once the scoring server is online.
            </p>
          )}
          {entries !== null && entries.length === 0 && (
            <p className="leaderboard-note" data-testid="leaderboard-empty">
              No teams registered yet. Be the first to collapse into the standings.
            </p>
          )}
          {entries !== null && entries.length > 0 && (
            <ol className="leaderboard-list" data-testid="leaderboard-list">
              {entries.map((e) => (
                <li key={e.teamId} className={e.rank <= 3 ? "leaderboard-row top" : "leaderboard-row"} data-testid={`leaderboard-row-${e.rank}`}>
                  <span className="leaderboard-rank">{String(e.rank).padStart(2, "0")}</span>
                  <span className="leaderboard-team">
                    {e.teamName}
                    <small>{e.memberCount} {e.memberCount === 1 ? "member" : "members"} · {e.solves} {e.solves === 1 ? "solve" : "solves"}</small>
                  </span>
                  <span className="leaderboard-points">{e.points} pts</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <ChallengesBoard user={user} onSolved={reloadBoard} />
      </div>
      <div className="odessey-mark" aria-hidden="true">|0&gt;</div>
    </main>
  );
}

export default OdesseyPage;
