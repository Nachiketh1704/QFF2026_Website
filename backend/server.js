const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const crypto = require("crypto");
const connectDB = require("./config/db");
const app = express();

app.use(cors());
app.use(express.json());

// Register models with mongoose so they are loaded
const User = require("./models/User");
const Team = require("./models/Team");
const Registration = require("./models/Registration");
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
const MAX_TEAM_SIZE = 10; // including captain

const genId = (prefix) =>
  `${prefix}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

function cleanPhone(value) {
  return String(value || "").trim();
}
function phoneDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

app.post("/api/register", async (req, res) => {
  const created = { registration: null, team: null, users: [] };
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

    const captain = await User.create({
      userId: genId("USR"),
      name: captainName,
      email: captainEmail,
      phone: captainPhone,
      role: "captain",
      teamId,
      registrationId,
    });
    created.users.push(captain);
    created.team.ownerUserId = captain.userId;
    await created.team.save();

    for (const m of members) {
      const u = await User.create({
        userId: genId("USR"),
        name: m.name,
        email: m.email,
        phone: m.phone || undefined,
        role: "member",
        teamId,
        registrationId,
      });
      created.users.push(u);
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

// Challenges
app.get("/api/challenges", async (req, res) => {
  try {
    const challenges = await mongoose.model("Challenge").find({ status: "active" });
    res.json(challenges);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// TeamChallenge: list submissions for a team
app.get("/api/team-challenges/:teamId", async (req, res) => {
  try {
    const challenges = await mongoose
      .model("TeamChallenge")
      .find({ teamId: req.params.teamId })
      .populate("challengeId", "title tier basePoints firstBloodBonus speedBonusMultiplier");
    res.json(challenges);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// TeamChallenge: submit solution and award points
app.post("/api/team-challenges/submit", async (req, res) => {
  try {
    const { teamId, challengeId, submissionId } = req.body;
    const teamChallenge = await mongoose
      .model("TeamChallenge")
      .findOne({ teamId, challengeId });
    if (!teamChallenge) {
      return res.status(404).json({ error: "TeamChallenge not found" });
    }
    // Mark as solved
    teamChallenge.status = "solved";
    teamChallenge.submissionId = submissionId;
    teamChallenge.solvedAt = new Date();

    // Determine first blood
    const alreadySolved = await mongoose
      .model("TeamChallenge")
      .countDocuments({ challengeId, status: "solved" });
    if (alreadySolved === 1) {
      teamChallenge.firstBlood = true;
    }

    // Compute points: basePoints + firstBloodBonus + speedBonus
    const challenge = await mongoose.model("Challenge").findById(challengeId);
    if (!challenge) return res.status(404).json({ error: "Challenge not found" });

    const timeDiff = new Date() - new Date(challenge.startDate); // ms
    const hoursSinceStart = timeDiff / (1000 * 60 * 60);
    const speedMultiplier = challenge.speedBonusMultiplier || 1.0;
    let speedBonus = 0;
    if (hoursSinceStart <= 24) speedBonus = Math.round(challenge.basePoints * 0.2); // example 20% early bonus
    else if (hoursSinceStart <= 48) speedBonus = Math.round(challenge.basePoints * 0.1);

    const firstBloodBonus = teamChallenge.firstBlood ? challenge.firstBloodBonus : 0;
    const totalPoints = challenge.basePoints + firstBloodBonus + speedBonus;

    teamChallenge.pointsAwarded = totalPoints;
    await teamChallenge.save();

    res.json({
      pointsAwarded: totalPoints,
      firstBlood: teamChallenge.firstBlood,
      speedBonus,
      totalPoints,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Start server
const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  })
  .catch((err) => console.error("DB connection error:", err.message));
