const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const connectDB = require("./config/db");
const app = express();

app.use(cors());
app.use(express.json());
// Tolerate duplicate slashes in paths (e.g. REACT_APP_API_URL with a trailing
// slash producing //auth/signup) by collapsing them before routing.
app.use((req, res, next) => {
  if (req.url.includes("//")) req.url = req.url.replace(/\/{2,}/g, "/");
  next();
});

// Register models with mongoose so they are loaded
const User = require("./models/User");
const Team = require("./models/Team");
const Registration = require("./models/Registration");
const ScoreEvent = require("./models/ScoreEvent");
const { hashPassword, verifyPassword, signToken, requireAuth } = require("./auth");
require("./models/Challenge");
require("./models/TeamChallenge");

// --- API Routes ---

// Health check
app.get("/api/health", (req, res) => res.json({ status: "ok" }));

// Teams
app.get("/api/teams", async (req, res) => {
  try {
    const teams = await mongoose.model("Team").find();
    res.json(teams);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/teams", async (req, res) => {
  try {
    const team = new mongoose.model("Team")({ teamId: genId("TEAM"), ...req.body });
    await team.save();
    res.json(team);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Users / Registration -------------------------------------------------------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_TEAM_SIZE = 4; // including captain

const genId = (prefix) =>
  `${prefix}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

function cleanPhone(value) {
  return String(value || "").trim();
}
function phoneDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

app.post("/api/register", async (req, res) => {
  const created = { registration: null, team: null, users: [], linkedUsers: [] };
  try {
    const body = req.body || {};
    const teamName = String(body.teamName || "").trim();
    const captainName = String(body.captainName || "").trim();
    const captainEmail = String(body.captainEmail || "").trim().toLowerCase();
    const captainPhone = cleanPhone(body.captainPhone);

    // Normalise member rows: drop fully-empty rows, keep partial for validation
    const rawMembers = Array.isArray(body.members) ? body.members : [];
    const members = rawMembers
      .map((m) => ({
        name: String((m && m.name) || "").trim(),
        email: String((m && m.email) || "").trim().toLowerCase(),
        phone: cleanPhone(m && m.phone),
      }))
      .filter((m) => m.name || m.email || m.phone);

    // --- Validation ---
    const errors = [];
    if (!teamName) errors.push("Team name is required.");
    if (!captainName) errors.push("Captain name is required.");
    if (!captainEmail || !EMAIL_RE.test(captainEmail)) errors.push("A valid captain email is required.");
    if (phoneDigits(captainPhone).length < 7) errors.push("A valid captain phone number is required.");
    if (1 + members.length > MAX_TEAM_SIZE) errors.push(`Team size cannot exceed ${MAX_TEAM_SIZE} (captain + ${MAX_TEAM_SIZE - 1} members).`);
    const allEmails = [captainEmail, ...members.map((m) => m.email).filter(Boolean)];
    if (new Set(allEmails).size !== allEmails.length) errors.push("Duplicate email within your team.");
    members.forEach((m, idx) => {
      if (!m.name) errors.push(`Member ${idx + 1}: name is required.`);
      if (!m.email || !EMAIL_RE.test(m.email)) errors.push(`Member ${idx + 1}: a valid email is required.`);
      if (m.phone && phoneDigits(m.phone).length < 7) errors.push(`Member ${idx + 1}: phone number looks invalid.`);
    });
    if (errors.length) return res.status(400).json({ error: errors.join(" "), errors });

    // --- Duplicate checks ---
    const dupTeam = await Registration.findOne({
      teamName: { $regex: `^${teamName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
    });
    if (dupTeam) return res.status(409).json({ error: "This team name is already registered." });

    const memberEmails = members.map((m) => m.email);
    const dupEmail = await Registration.findOne({
      $or: [
        { captainEmail: { $in: allEmails } },
        { "members.email": { $in: memberEmails } },
      ],
    });
    if (dupEmail) return res.status(409).json({ error: "One of these email addresses is already registered." });

    // --- Create documents (with cleanup on failure) ---
    const registrationId = genId("QFF26");
    const teamId = genId("TEAM");

    created.registration = await Registration.create({
      registrationId,
      teamName,
      teamId,
      captainName,
      captainEmail,
      captainPhone,
      members,
      memberCount: 1 + members.length,
      status: "registered",
      source: "website",
    });

    created.team = await Team.create({
      teamId,
      name: teamName,
      status: "active",
      captainEmail,
      memberCount: 1 + members.length,
      registrationId,
    });

    // Participants may already have login accounts (same email): link those
    // accounts to this team instead of failing on the unique-email index.
    const findOrCreateParticipant = async ({ name, email, phone, role }) => {
      const existing = await User.findOne({ email });
      if (existing) {
        created.linkedUsers.push({ user: existing, teamId: existing.teamId, registrationId: existing.registrationId, role: existing.role });
        existing.teamId = teamId;
        existing.registrationId = registrationId;
        existing.role = role;
        if (phone && !existing.phone) existing.phone = phone;
        await existing.save();
        return existing;
      }
      const u = await User.create({ userId: genId("USR"), name, email, phone: phone || undefined, role, teamId, registrationId });
      created.users.push(u);
      return u;
    };

    const captain = await findOrCreateParticipant({ name: captainName, email: captainEmail, phone: captainPhone, role: "captain" });
    created.team.ownerUserId = captain.userId;
    await created.team.save();

    for (const m of members) {
      await findOrCreateParticipant({ name: m.name, email: m.email, phone: m.phone, role: "member" });
    }

    return res.status(201).json({
      message: `Registration successful for team "${teamName}".`,
      registrationId,
      teamId,
      teamName,
      memberCount: created.registration.memberCount,
      status: created.registration.status,
    });
  } catch (e) {
    // Roll back partial creates so a failed signup leaves no orphan docs
    try {
      if (created.registration) await Registration.deleteOne({ _id: created.registration._id });
      if (created.team) await Team.deleteOne({ _id: created.team._id });
      if (created.users.length) await User.deleteMany({ _id: { $in: created.users.map((u) => u._id) } });
      for (const linked of created.linkedUsers || []) {
        linked.user.teamId = linked.teamId;
        linked.user.registrationId = linked.registrationId;
        linked.user.role = linked.role;
        await linked.user.save();
      }
    } catch (_) { /* best effort */ }
    if (e && e.code === 11000) {
      return res.status(409).json({ error: "This team name or email is already registered." });
    }
    return res.status(500).json({ error: e.message });
  }
});

// List registrations (organizers only: requires x-admin-key == ADMIN_KEY env)
app.get("/api/registrations", async (req, res) => {
  try {
    if (!process.env.ADMIN_KEY) {
      return res.status(503).json({ error: "ADMIN_KEY is not configured on the server." });
    }
    if (req.get("x-admin-key") !== process.env.ADMIN_KEY) {
      return res.status(401).json({ error: "Unauthorized." });
    }
    const registrations = await Registration.find().sort({ createdAt: -1 }).lean();
    res.json({ count: registrations.length, registrations });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/registrations/:registrationId", async (req, res) => {
  try {
    const registration = await Registration.findOne({ registrationId: req.params.registrationId }).lean();
    if (!registration) return res.status(404).json({ error: "Registration not found." });
    res.json(registration);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// --- Participant accounts (signup / login) ----------------------------------
// Individual participants log in to view challenges and submit flags.
// Team registration (/api/register) creates password-less User records for
// captain/members; signing up with that same email claims the account
// (sets a password) while keeping the team link.

const publicUser = (u) =>
  u && {
    userId: u.userId,
    name: u.name,
    email: u.email,
    phone: u.phone || null,
    role: u.role,
    teamId: u.teamId || null,
    registrationId: u.registrationId || null,
  };

const issueAuth = (res, status, user, message) =>
  res.status(status).json({ message, token: signToken({ sub: user.userId, email: user.email, name: user.name, role: user.role, teamId: user.teamId || null }), user: publicUser(user) });

app.post("/api/auth/signup", async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!name) return res.status(400).json({ error: "Your name is required." });
    if (!email || !EMAIL_RE.test(email)) return res.status(400).json({ error: "A valid email is required." });
    if (password.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters." });

    const existing = await User.findOne({ email });
    if (existing && existing.passwordHash) {
      return res.status(409).json({ error: "An account with this email already exists. Please log in." });
    }
    const passwordHash = await hashPassword(password);
    if (existing) {
      // Claim the team-registered participant account
      existing.passwordHash = passwordHash;
      await existing.save();
      return issueAuth(res, 200, existing.toObject(), `Welcome back, ${existing.name}. Your account is now linked to your team.`);
    }
    const user = await User.create({
      userId: genId("USR"),
      name,
      email,
      passwordHash,
      role: "user",
      teamId: null,
    });
    return issueAuth(res, 201, user.toObject(), `Account created. Welcome, ${name}.`);
  } catch (e) {
    if (e && e.code === 11000) return res.status(409).json({ error: "An account with this email already exists. Please log in." });
    return res.status(500).json({ error: e.message });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!email || !password) return res.status(400).json({ error: "Email and password are required." });
    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ error: "Invalid email or password." });
    if (!user.passwordHash) {
      // Registered as a team member by their leader, but no password set yet
      return res.status(401).json({ error: "This email is registered with a team but has no password yet. Please sign up with the same email to claim your account." });
    }
    if (!(await verifyPassword(password, user.passwordHash))) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    return issueAuth(res, 200, user.toObject(), `Welcome back, ${user.name}.`);
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

app.get("/api/auth/me", requireAuth, async (req, res) => {
  try {
    const user = await User.findOne({ userId: req.user.sub }).lean();
    if (!user) return res.status(401).json({ error: "Account not found. Please log in again." });
    res.json({ user: publicUser(user) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Leaderboard freeze: from LEADERBOARD_FREEZE_AT (ISO timestamp) onwards the
// PUBLIC standings (leaderboard, history graph, dashboard rank) show the
// snapshot as of that moment. Submissions keep scoring as normal — teams
// still see their own live total on their dashboard — so the final reveal
// at close reflects everything solved after the freeze.
const LEADERBOARD_FREEZE_AT = process.env.LEADERBOARD_FREEZE_AT ? new Date(process.env.LEADERBOARD_FREEZE_AT) : null;
const freezeTime = () =>
  LEADERBOARD_FREEZE_AT && !Number.isNaN(LEADERBOARD_FREEZE_AT.getTime()) ? LEADERBOARD_FREEZE_AT : null;
const frozenCutoff = () => {
  const t = freezeTime();
  return t && Date.now() >= t.getTime() ? t : null;
};
async function pointsByTeamAsOf(cutoff) {
  const rows = await ScoreEvent.aggregate([
    { $match: { occurredAt: { $lte: cutoff } } },
    { $group: { _id: "$teamId", points: { $sum: "$deltaPoints" } } },
  ]);
  return new Map(rows.map((r) => [r._id, r.points]));
}
async function solvesByTeamAsOf(cutoff) {
  const rows = await mongoose.model("TeamChallenge").aggregate([
    { $match: { status: "solved", solvedAt: { $lte: cutoff } } },
    { $group: { _id: "$teamId", count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [r._id, r.count]));
}

// Challenge opening: a challenge may be listed/submitted only once the
// competition is open. Seeding a challenge (even as "active") must never by
// itself open it — the seed script used to set startDate = seed time, so
// prep-seeding made challenges visible+solveable before the announcement.
// Gates, all fail-closed (missing/invalid dates = not open):
//   1. CHALLENGES_OPEN_AT (optional global kickoff, ISO timestamp), and
//   2. the challenge's own startDate/endDate window.
// Listings also filter on startDate <= now in the query (which additionally
// excludes docs with no startDate), so future waves never leak early.
const CHALLENGES_OPEN_AT = process.env.CHALLENGES_OPEN_AT ? new Date(process.env.CHALLENGES_OPEN_AT) : null;
const challengesOpenTime = () =>
  CHALLENGES_OPEN_AT && !Number.isNaN(CHALLENGES_OPEN_AT.getTime()) ? CHALLENGES_OPEN_AT : null;
const competitionOpen = (now = new Date()) => {
  const t = challengesOpenTime();
  return !t || now >= t;
};
const challengeWindow = (challenge, now = new Date()) => {
  if (!competitionOpen(now)) return "not-open";
  const start = challenge.startDate ? new Date(challenge.startDate) : null;
  if (!start || Number.isNaN(start.getTime()) || now < start) return "not-open";
  const end = challenge.endDate ? new Date(challenge.endDate) : null;
  if (!end || Number.isNaN(end.getTime()) || now > end) return "ended";
  return "open";
};
const openChallengesFilter = (now = new Date()) =>
  competitionOpen(now) ? { status: "active", startDate: { $lte: now } } : { _id: { $exists: false } };

// Leaderboard: teams ranked by total points (earliest reached wins ties are
// broken by registration order here; solve-time tie-break added with scoring)
app.get("/api/leaderboard", async (req, res) => {
  try {
    const teams = await Team.find({ status: "active" })
      .select("teamId name memberCount totalPoints createdAt")
      .lean();
    const solvedCounts = await mongoose
      .model("TeamChallenge")
      .aggregate([
        { $match: { status: "solved" } },
        { $group: { _id: "$teamId", count: { $sum: 1 } } },
        { $project: { _id: 0, teamId: "$_id", count: 1 } },
      ]);
    const solvesByTeam = new Map(solvedCounts.map((s) => [s.teamId, s.count]));

    const cutoff = frozenCutoff();
    const frozenPoints = cutoff ? await pointsByTeamAsOf(cutoff) : null;
    const frozenSolves = cutoff ? await solvesByTeamAsOf(cutoff) : null;

    const entries = teams
      .map((t) => ({
        rank: 0,
        teamId: t.teamId,
        teamName: t.name,
        memberCount: t.memberCount || 1,
        points: cutoff ? frozenPoints.get(t.teamId) || 0 : t.totalPoints || 0,
        solves: cutoff ? frozenSolves.get(t.teamId) || 0 : solvesByTeam.get(t.teamId) || 0,
        registeredAt: t.createdAt,
      }))
      .sort((a, b) => b.points - a.points || new Date(a.registeredAt) - new Date(b.registeredAt))
      .map((e, i) => ({ ...e, rank: i + 1 }));

    res.json({
      count: entries.length,
      frozen: Boolean(cutoff),
      freezeAt: freezeTime() ? freezeTime().toISOString() : null,
      leaderboard: entries,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Points-vs-time history for the Odessey graph.
// Returns, for the top teams (default 10, ?limit=1..25), every score event
// in chronological order so the frontend can plot cumulative points over time.
// Teams with points but no recorded events (e.g. manually seeded totals)
// get one synthetic event at registration time so they still appear.
app.get("/api/leaderboard/history", async (req, res) => {
  try {
    const limit = Math.min(25, Math.max(1, parseInt(req.query.limit, 10) || 10));

    const teams = await Team.find({ status: "active" })
      .select("teamId name memberCount totalPoints createdAt")
      .lean();
    const cutoff = frozenCutoff();
    const frozenPoints = cutoff ? await pointsByTeamAsOf(cutoff) : null;
    const ranked = teams
      .map((t) => ({
        teamId: t.teamId,
        teamName: t.name,
        points: cutoff ? frozenPoints.get(t.teamId) || 0 : t.totalPoints || 0,
        registeredAt: t.createdAt,
      }))
      .sort((a, b) => b.points - a.points || new Date(a.registeredAt) - new Date(b.registeredAt))
      .map((e, i) => ({ ...e, rank: i + 1 }));

    const events = await ScoreEvent.find(cutoff ? { occurredAt: { $lte: cutoff } } : {})
      .select("teamId teamName deltaPoints totalPoints occurredAt")
      .sort({ occurredAt: 1 })
      .lean();
    const eventsByTeam = new Map();
    for (const ev of events) {
      if (!eventsByTeam.has(ev.teamId)) eventsByTeam.set(ev.teamId, []);
      eventsByTeam.get(ev.teamId).push({
        occurredAt: ev.occurredAt,
        deltaPoints: ev.deltaPoints,
        totalPoints: ev.totalPoints,
      });
    }

    const series = [];
    for (const t of ranked) {
      let teamEvents = eventsByTeam.get(t.teamId) || [];
      if (!teamEvents.length && t.points > 0) {
        teamEvents = [{ occurredAt: t.registeredAt, deltaPoints: t.points, totalPoints: t.points }];
      }
      if (!teamEvents.length && t.points === 0) continue;
      series.push({ ...t, events: teamEvents });
      if (series.length >= limit) break;
    }

    const allTimes = series.flatMap((s) => s.events.map((e) => new Date(e.occurredAt).getTime()));
    res.json({
      count: series.length,
      frozen: Boolean(cutoff),
      freezeAt: freezeTime() ? freezeTime().toISOString() : null,
      minTime: allTimes.length ? new Date(Math.min(...allTimes)).toISOString() : null,
      maxTime: allTimes.length ? new Date(Math.max(...allTimes)).toISOString() : null,
      teams: series.map((s) => ({
        rank: s.rank,
        teamId: s.teamId,
        teamName: s.teamName,
        points: s.points,
        events: s.events.map((e) => ({
          occurredAt: new Date(e.occurredAt).toISOString(),
          deltaPoints: e.deltaPoints,
          totalPoints: e.totalPoints,
        })),
      })),
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Team dashboard: the logged-in participant's team, its members, per-member
// contributions, and every challenge's completion status (incl. who solved it).
app.get("/api/team-dashboard", requireAuth, async (req, res) => {
  try {
    const me = { userId: req.user.sub, name: req.user.name, email: req.user.email, phone: req.user.phone || null, role: req.user.role, teamId: req.user.teamId };
    if (!req.user.teamId) return res.json({ user: me, team: null });

    const team = await Team.findOne({ teamId: req.user.teamId }).lean();
    if (!team) return res.json({ user: me, team: null });

    const isCaptain = req.user.role === "captain" || team.ownerUserId === req.user.sub;

    // Rank follows the public (possibly frozen) board; the team's own
    // totalPoints in stats below stays live.
    const cutoff = frozenCutoff();
    const frozenPoints = cutoff ? await pointsByTeamAsOf(cutoff) : null;
    const ranked = await Team.find({ status: "active" }).select("teamId totalPoints createdAt").lean();
    const effectivePoints = (t) => (cutoff ? frozenPoints.get(t.teamId) || 0 : t.totalPoints || 0);
    ranked.sort((a, b) => effectivePoints(b) - effectivePoints(a) || new Date(a.createdAt) - new Date(b.createdAt));
    const rank = ranked.findIndex((t) => t.teamId === team.teamId) + 1;

    const memberDocs = await User.find({ teamId: team.teamId }).lean();
    const solvedTCs = await mongoose.model("TeamChallenge").find({ teamId: team.teamId, status: "solved" }).lean();
    const tcByChallenge = new Map(solvedTCs.map((tc) => [String(tc.challengeId), tc]));
    const byMember = new Map();
    for (const tc of solvedTCs) {
      const key = tc.solvedByUserId || "unknown";
      const agg = byMember.get(key) || { solves: 0, points: 0 };
      agg.solves += 1;
      agg.points += tc.pointsAwarded || 0;
      byMember.set(key, agg);
    }
    const members = memberDocs
      .map((m) => ({
        userId: m.userId,
        name: m.name,
        email: m.email,
        role: m.role,
        solves: byMember.get(m.userId)?.solves || 0,
        points: byMember.get(m.userId)?.points || 0,
      }))
      .sort((a, b) => (a.role === "captain" ? -1 : b.role === "captain" ? 1 : a.name.localeCompare(b.name)));

    const challengeDocs = await mongoose.model("Challenge").find(openChallengesFilter()).sort({ basePoints: 1 }).lean();
    const challenges = challengeDocs.map((c) => {
      const tc = tcByChallenge.get(String(c._id));
      return {
        id: String(c._id),
        challengeId: c.challengeId,
        title: c.title,
        category: c.category || "",
        tier: c.tier,
        basePoints: c.basePoints,
        solved: Boolean(tc),
        pointsAwarded: tc ? tc.pointsAwarded : 0,
        solvedByName: tc ? tc.solvedByName || null : null,
        solvedAt: tc ? tc.solvedAt : null,
        firstBlood: tc ? Boolean(tc.firstBlood) : false,
      };
    });

    const solvedCount = challenges.filter((c) => c.solved).length;
    return res.json({
      user: me,
      currentUserId: req.user.sub,
      isCaptain,
      canRemoveMembers: isCaptain,
      leaderboardFrozen: Boolean(cutoff),
      freezeAt: freezeTime() ? freezeTime().toISOString() : null,
      team: {
        teamId: team.teamId,
        name: team.name,
        ownerUserId: team.ownerUserId || null,
        memberCount: team.memberCount || members.length,
        totalPoints: team.totalPoints || 0,
        createdAt: team.createdAt,
        registrationId: team.registrationId || null,
      },
      rank: rank || null,
      stats: {
        totalPoints: team.totalPoints || 0,
        solvedCount,
        totalChallenges: challenges.length,
        completionPercent: challenges.length ? Math.round((solvedCount / challenges.length) * 100) : 0,
        firstBloods: challenges.filter((c) => c.firstBlood).length,
      },
      members,
      challenges,
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// Remove a member from the caller's team (captain/owner only).
// The member's account is kept as a solo participant (team link cleared, so
// they can claim/login solo, be re-registered elsewhere, and solve solo).
// Points/solves already credited to the team stay with the team.
app.delete("/api/team-dashboard/members/:userId", requireAuth, async (req, res) => {
  try {
    if (!req.user.teamId) return res.status(403).json({ error: "You are not part of a team." });

    const team = await Team.findOne({ teamId: req.user.teamId });
    if (!team) return res.status(404).json({ error: "Team not found." });

    const isCaptain = req.user.role === "captain" || team.ownerUserId === req.user.sub;
    if (!isCaptain) return res.status(403).json({ error: "Only the team captain can remove members." });

    const targetUserId = req.params.userId;
    if (!targetUserId || targetUserId === req.user.sub) {
      return res.status(400).json({ error: "The team captain cannot be removed." });
    }

    const target = await User.findOne({ userId: targetUserId });
    if (!target || target.teamId !== team.teamId) {
      return res.status(404).json({ error: "Member not found in your team." });
    }
    if (target.role === "captain" || target.userId === team.ownerUserId) {
      return res.status(400).json({ error: "The team captain cannot be removed." });
    }

    const removed = { userId: target.userId, name: target.name, email: target.email };

    target.teamId = null;
    target.registrationId = null;
    target.role = "user";
    await target.save();

    // Keep the original registration in sync: drop them from its member list
    // (otherwise their email would block re-registering with another team).
    const registration = team.registrationId
      ? await Registration.findOne({ registrationId: team.registrationId })
      : await Registration.findOne({ teamId: team.teamId });
    if (registration) {
      registration.members = (registration.members || []).filter((m) => m.email !== removed.email);
      registration.memberCount = 1 + registration.members.length;
      await registration.save();
    }

    const memberCount = await User.countDocuments({ teamId: team.teamId });
    team.memberCount = memberCount;
    await team.save();

    return res.json({
      message: `${removed.name} has been removed from team "${team.name}".`,
      removedUser: removed,
      teamId: team.teamId,
      teamName: team.name,
      memberCount,
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// Release a wave of challenges (organizers only: x-admin-key == ADMIN_KEY).
// Body: { "wave": 2 } activates every draft challenge in that wave
// (Wave 1 = Bronze, Wave 2 = Silver, Wave 3 = the three Golds).
// Activating only flips status to "active": a challenge still becomes
// listable/submittable only inside its startDate..endDate window (and after
// CHALLENGES_OPEN_AT, if set), so activating early cannot open it early.
const WAVE3_TITLES = new Set(["Quantum Ghost", "Schrödinger's Box", "Mishear"]);
const waveOfChallenge = (c) => (WAVE3_TITLES.has(c.title) ? 3 : c.tier === "Silver" ? 2 : 1);
app.post("/api/admin/challenges/activate", async (req, res) => {
  try {
    if (!process.env.ADMIN_KEY) {
      return res.status(503).json({ error: "ADMIN_KEY is not configured on the server." });
    }
    if (req.get("x-admin-key") !== process.env.ADMIN_KEY) {
      return res.status(401).json({ error: "Unauthorized." });
    }
    const wave = parseInt(req.body?.wave, 10);
    if (![1, 2, 3].includes(wave)) {
      return res.status(400).json({ error: "Provide { wave: 1 | 2 | 3 }." });
    }
    const Challenge = mongoose.model("Challenge");
    const drafts = await Challenge.find({ status: "draft" }).select("challengeId title tier").lean();
    const targets = drafts.filter((c) => waveOfChallenge(c) === wave);
    if (targets.length) {
      await Challenge.updateMany({ _id: { $in: targets.map((t) => t._id) } }, { $set: { status: "active" } });
    }
    return res.json({
      wave,
      activatedCount: targets.length,
      activated: targets.map((t) => t.title),
    });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// Challenges (participants only: login required to view and submit).
// Only challenges inside their open window are listed — an "active"
// challenge whose startDate is still in the future (or before the global
// CHALLENGES_OPEN_AT kickoff) stays hidden until its wave actually opens.
const subjectKeyFor = (user) => user.teamId || `USER:${user.sub}`;

// Resolve an "active" challenge by Mongo _id (24-hex) or by slug challengeId.
const findActiveChallenge = (param) => {
  const query = { status: "active" };
  if (/^[a-f\d]{24}$/i.test(param)) query.$or = [{ _id: param }, { challengeId: param }];
  else query.challengeId = param;
  return mongoose.model("Challenge").findOne(query).select("+flagHash");
};

app.get("/api/challenges", requireAuth, async (req, res) => {
  try {
    const challenges = await mongoose.model("Challenge").find(openChallengesFilter()).sort({ basePoints: 1 }).lean();
    const solved = await mongoose
      .model("TeamChallenge")
      .find({ teamId: subjectKeyFor(req.user), status: "solved" })
      .lean();
    const solvedByChallenge = new Map(solved.map((tc) => [String(tc.challengeId), tc]));
    res.json({
      count: challenges.length,
      opensAt: challengesOpenTime() ? challengesOpenTime().toISOString() : null,
      challenges: challenges.map((c) => {
        const tc = solvedByChallenge.get(String(c._id));
        return {
          id: String(c._id),
          challengeId: c.challengeId,
          title: c.title,
          description: c.description || "",
          category: c.category || "",
          tier: c.tier,
          basePoints: c.basePoints,
          firstBloodBonus: c.firstBloodBonus || 0,
          solved: Boolean(tc),
          pointsAwarded: tc ? tc.pointsAwarded : 0,
          solvedAt: tc ? tc.solvedAt : null,
        };
      }),
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Participant challenge files (attachments named in descriptions, e.g.
// garden.qasm, alice.csv, quantum_ghost.zip). Login required, and only for
// challenges inside their open window — a closed/draft/future challenge's
// files stay inaccessible. The same folders also hold answer material
// (flag.txt, correct_submission.json, ...): those names are blocklisted and
// never served. Filenames must be plain basenames confined to the
// challenge's own folder (no traversal).
const CHALLENGES_DIR = path.join(__dirname, "..", "challenges");
const BLOCKED_FILE_NAMES = new Set(["flag.txt", "falg.txt", "flags.txt", "correct_submission.json"]);
const isBlockedFileName = (name) => BLOCKED_FILE_NAMES.has(name.toLowerCase()) || /^flag/i.test(name);
const slugifyFolder = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function challengeFolder(challengeId) {
  let dirs;
  try {
    dirs = fs.readdirSync(CHALLENGES_DIR, { withFileTypes: true });
  } catch (_) {
    return null;
  }
  const dir = dirs.find((d) => d.isDirectory() && slugifyFolder(d.name) === challengeId);
  return dir ? path.join(CHALLENGES_DIR, dir.name) : null;
}

function participantFiles(folder) {
  let entries;
  try {
    entries = fs.readdirSync(folder, { withFileTypes: true });
  } catch (_) {
    return [];
  }
  return entries
    .filter((e) => e.isFile() && !isBlockedFileName(e.name))
    .map((e) => {
      let size = 0;
      try {
        size = fs.statSync(path.join(folder, e.name)).size;
      } catch (_) {
        size = 0;
      }
      return { name: e.name, size };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Shared gate for the file endpoints. Sends the error response and returns
// null when the challenge is not (yet) downloadable. Files of an ended
// challenge stay downloadable (they were public while it was open; flag
// submission remains closed) — answer files are blocklisted regardless.
async function loadDownloadableChallenge(req, res) {
  const now = new Date();
  if (!competitionOpen(now)) {
    res.status(403).json({ error: "Challenges have not opened yet." });
    return null;
  }
  const challenge = await findActiveChallenge(req.params.challengeId);
  if (!challenge) {
    res.status(404).json({ error: "Challenge not found." });
    return null;
  }
  if (challengeWindow(challenge, now) === "not-open") {
    res.status(403).json({ error: "This challenge has not opened yet." });
    return null;
  }
  return challenge;
}

app.get("/api/challenges/:challengeId/files", requireAuth, async (req, res) => {
  try {
    const challenge = await loadDownloadableChallenge(req, res);
    if (!challenge) return;
    const folder = challengeFolder(challenge.challengeId);
    res.json({ challengeId: challenge.challengeId, files: folder ? participantFiles(folder) : [] });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/challenges/:challengeId/files/:filename", requireAuth, async (req, res) => {
  try {
    const challenge = await loadDownloadableChallenge(req, res);
    if (!challenge) return;
    const raw = String(req.params.filename || "");
    const base = path.basename(raw);
    const folder = challengeFolder(challenge.challengeId);
    // Plain basename only (no separators/traversal), not blocklisted, and
    // present in the folder's participant-file allowlist.
    if (!folder || !base || base !== raw || isBlockedFileName(base)) {
      return res.status(404).json({ error: "File not found." });
    }
    if (!participantFiles(folder).some((f) => f.name === base)) {
      return res.status(404).json({ error: "File not found." });
    }
    const full = path.resolve(folder, base);
    if (!full.startsWith(path.resolve(folder) + path.sep)) {
      return res.status(404).json({ error: "File not found." });
    }
    return res.download(full, base);
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// Submit a flag for a challenge. Points go to the participant's team when
// they belong to one (captain/member via team registration); solo accounts
// are tracked individually until they are part of a team.
app.post("/api/challenges/:challengeId/submit", requireAuth, async (req, res) => {
  try {
    const now = new Date();
    // Global kickoff gate first: before CHALLENGES_OPEN_AT nothing is
    // submittable, whatever a challenge's own status/startDate say.
    if (!competitionOpen(now)) return res.status(403).json({ error: "Challenges have not opened yet." });

    const challenge = await findActiveChallenge(req.params.challengeId);
    if (!challenge) return res.status(404).json({ error: "Challenge not found." });
    if (!challenge.flagHash) return res.status(503).json({ error: "This challenge is not configured yet." });

    // Fail-closed window check: missing/invalid startDate = not open yet,
    // missing/invalid endDate = treated as ended (previously both were
    // silently skipped by truthiness checks, i.e. fail-open).
    const window = challengeWindow(challenge, now);
    if (window === "not-open") return res.status(403).json({ error: "This challenge has not opened yet." });
    if (window === "ended") return res.status(403).json({ error: "This challenge has ended." });

    const flag = String(req.body?.flag || req.body?.answer || "").trim();
    if (!flag) return res.status(400).json({ error: "Enter a flag to submit." });

    const TeamChallenge = mongoose.model("TeamChallenge");
    const subjectKey = subjectKeyFor(req.user);
    const challengeKey = String(challenge._id);
    let tc = await TeamChallenge.findOne({ teamId: subjectKey, challengeId: challengeKey });
    if (tc && tc.status === "solved") {
      return res.status(400).json({ error: "You have already solved this challenge.", correct: true, alreadySolved: true, pointsAwarded: tc.pointsAwarded });
    }
    if (!tc) tc = new TeamChallenge({ teamId: subjectKey, challengeId: challengeKey });

    const digest = crypto.createHash("sha256").update(flag).digest("hex");
    const a = Buffer.from(digest);
    const b = Buffer.from(challenge.flagHash);
    const correct = a.length === b.length && crypto.timingSafeEqual(a, b);

    tc.attempts = (tc.attempts || 0) + 1;
    tc.lastAttemptAt = now;
    if (!correct) {
      tc.status = "failed";
      await tc.save();
      return res.json({ correct: false, error: "Incorrect flag. Try again." });
    }

    const firstBlood = (await TeamChallenge.countDocuments({ challengeId: challengeKey, status: "solved" })) === 0;
    const hoursSinceStart = challenge.startDate ? (now - new Date(challenge.startDate)) / 3600000 : 999;
    const speedBonus = hoursSinceStart <= 24 ? Math.round(challenge.basePoints * 0.2) : hoursSinceStart <= 48 ? Math.round(challenge.basePoints * 0.1) : 0;
    const firstBloodBonus = firstBlood ? challenge.firstBloodBonus || 0 : 0;
    const pointsAwarded = challenge.basePoints + firstBloodBonus + speedBonus;

    tc.status = "solved";
    tc.solvedAt = now;
    tc.pointsAwarded = pointsAwarded;
    tc.speedBonus = speedBonus;
    tc.firstBlood = firstBlood;
    tc.solvedByUserId = req.user.sub;
    tc.solvedByName = req.user.name;
    await tc.save();

    let teamTotalPoints = null;
    if (req.user.teamId) {
      const team = await Team.findOne({ teamId: req.user.teamId });
      if (team) {
        team.totalPoints = (team.totalPoints || 0) + pointsAwarded;
        teamTotalPoints = team.totalPoints;
        await team.save();
        await ScoreEvent.create({
          teamId: team.teamId,
          teamName: team.name,
          deltaPoints: pointsAwarded,
          totalPoints: teamTotalPoints,
          reason: firstBlood ? "first-blood-bonus" : "solve",
          challengeId: challengeKey,
          occurredAt: now,
        });
      }
    }

    return res.json({
      correct: true,
      pointsAwarded,
      firstBlood,
      speedBonus,
      firstBloodBonus,
      teamTotalPoints,
      message: firstBlood ? "Correct — first blood!" : "Correct flag!",
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// TeamChallenge: list submissions for a team (own team / own submissions only)
app.get("/api/team-challenges/:teamId", requireAuth, async (req, res) => {
  try {
    if (req.params.teamId !== subjectKeyFor(req.user)) {
      return res.status(403).json({ error: "You can only view your own team's submissions." });
    }
    const challenges = await mongoose
      .model("TeamChallenge")
      .find({ teamId: req.params.teamId })
      .populate("challengeId", "title tier basePoints firstBloodBonus speedBonusMultiplier");
    res.json(challenges);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Deprecated: flagless submission is disabled. Participants submit flags via
// POST /api/challenges/:challengeId/submit (login required, flag checked server-side).
app.post("/api/team-challenges/submit", requireAuth, (req, res) => {
  res.status(410).json({ error: "Use POST /api/challenges/:challengeId/submit with your flag." });
});

// Start server
const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  })
  .catch((err) => console.error("DB connection error:", err.message));
