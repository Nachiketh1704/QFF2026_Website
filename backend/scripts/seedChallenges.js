// Seeds Odessey challenges from ../challenges/ into MongoDB.
// Only SHA-256 hashes of flags/answers are stored; plaintext never leaves this script.
// Usage: node scripts/seedChallenges.js
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const connectDB = require("../config/db");
const mongoose = require("mongoose");
const Challenge = require("../models/Challenge");

const ROOT = path.join(__dirname, "..", "..");
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").trim();
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const hash = (s) => crypto.createHash("sha256").update(String(s).trim()).digest("hex");
const tierFor = (p) => (p >= 400 ? "Gold" : p >= 250 ? "Silver" : "Bronze");
const fbFor = (t) => (t === "Gold" ? 100 : t === "Silver" ? 50 : 25);

const POINTS = {
  "Uncompute Me": 100,
  "Matching Bases": 100,
  "Return to Sender": 150,
  "Shor's Receipt": 150,
  "Gate Garden": 150,
  "Entangled Footprints": 200,
  "The Whispering Oracle": 200,
  "Marked State": 200,
  "One Query": 200,
  "Grover's Vault": 250,
  "The Fifth Seat": 250,
  "Teleport Corrections": 250,
  "Eve Was Bored": 300,
  "Syndrome Speak": 300,
  "Simon Says": 350,
  "Ghost in the Fourier Basis": 350,
  "Quantum Ghost": 400,
  "Schrödinger's Box": 450,
  Mishear: 500,
};

const CATEGORY = {
  "Uncompute Me": "Reversible Computing",
  "Matching Bases": "Protocols",
  "Return to Sender": "Protocols",
  "Shor's Receipt": "Algorithms",
  "Gate Garden": "Circuits",
  "Entangled Footprints": "OSINT",
  "The Whispering Oracle": "Algorithms",
  "Marked State": "Circuits",
  "One Query": "Circuits",
  "Grover's Vault": "Algorithms",
  "The Fifth Seat": "OSINT",
  "Teleport Corrections": "Protocols",
  "Eve Was Bored": "Protocols",
  "Syndrome Speak": "QEC",
  "Simon Says": "Algorithms",
  "Ghost in the Fourier Basis": "Algorithms",
  "Quantum Ghost": "Forensics",
  "Schrödinger's Box": "Pwn",
  Mishear: "QML",
};

// Wave release schedule for a 5-hour competition:
//   Wave 1 (Bronze) opens at kickoff, Wave 2 (Silver) at +75 min,
//   Wave 3 (Gold) at +165 min. Later waves seed as "draft"
//   (hidden + unsubmittable) until released — re-run with
//   RELEASE_WAVE=2 (then 3) and the original SEED_START_AT to open them.
const WAVE3_TITLES = new Set(["Quantum Ghost", "Schrödinger's Box", "Mishear"]);
const waveFor = (title, tier) => (WAVE3_TITLES.has(title) ? 3 : tier === "Silver" ? 2 : 1);
const WAVE_START_MINUTES = { 1: 0, 2: 75, 3: 165 };

function othersChallenges() {
  const text = read("challenges", "Others", "challs.txt");
  const flagsText = read("challenges", "Others", "flags.txt");
  const flags = {};
  for (const line of flagsText.split(/\r?\n/)) {
    const m = line.match(/^(\d)\)\s*(.+)$/);
    if (m) flags[Number(m[1])] = m[2].trim();
  }
  // Anchor on the known section headers ("3. Shor's Receipt") — descriptions
  // contain their own numbered lists that must not be treated as sections.
  const TITLES = [
    "The Whispering Oracle",
    "Return to Sender",
    "Shor's Receipt",
    "Grover's Vault",
    "Simon Says",
    "Syndrome Speak",
    "Uncompute Me",
    "Ghost in the Fourier Basis",
    "Eve Was Bored",
  ];
  const out = [];
  let searchFrom = 0;
  for (let i = 0; i < TITLES.length; i += 1) {
    const num = i + 1;
    const title = TITLES[i];
    const header = `${num}. ${title}`;
    const start = text.indexOf(header, searchFrom);
    if (start === -1) throw new Error(`Section "${header}" not found in challs.txt`);
    const bodyStart = text.indexOf("\n", start) + 1;
    const nextHeader = i + 1 < TITLES.length ? text.indexOf(`${num + 1}. ${TITLES[i + 1]}`, bodyStart) : -1;
    const description = text.slice(bodyStart, nextHeader === -1 ? undefined : nextHeader).trim();
    if (!flags[num]) throw new Error(`Missing flag for Others challenge ${num} (${title})`);
    out.push({ title, description, answer: flags[num] });
    searchFrom = bodyStart;
  }
  return out;
}

function namedChallenges() {
  const defs = [
    { title: "Entangled Footprints", folder: "Entangled Footprints", flagFile: "flag.txt", descFile: "chall.txt" },
    { title: "Quantum Ghost", folder: "Quantum Ghost", flagFile: "flag.txt", descFile: "chall.txt" },
    { title: "Schrödinger's Box", folder: "Schrödinger's Box", flagFile: "flag.txt", descFile: "chall.txt" },
    { title: "The Fifth Seat", folder: "The Fifth Seat", flagFile: "flag.txt", descFile: "chall.txt" },
    { title: "Matching Bases", folder: "Matching Bases", flagFile: "flag.txt", descFile: "README.md" },
    { title: "Gate Garden", folder: "Gate Garden", flagFile: "flag.txt", descFile: "README.md" },
    { title: "Marked State", folder: "Marked State", flagFile: "flag.txt", descFile: "README.md" },
    { title: "One Query", folder: "One Query", flagFile: "flag.txt", descFile: "README.md" },
    { title: "Teleport Corrections", folder: "Teleport Corrections", flagFile: "flag.txt", descFile: "README.md" },
  ];
  const out = defs.map((d) => ({
    title: d.title,
    description: read("challenges", d.folder, d.descFile),
    answer: read("challenges", d.folder, d.flagFile),
  }));
  const submission = JSON.parse(read("challenges", "Mishear", "correct_submission.json"));
  const bits = Array.isArray(submission.bits) ? submission.bits.join("") : String(submission.bits);
  out.push({
    title: "Mishear",
    description:
      read("challenges", "Mishear", "chall.txt") +
      "\n\nAnswer format: submit the 64-character bit string from correct_submission.json (bits field).",
    answer: bits,
  });
  return out;
}

(async () => {
  await connectDB();
  // SEED_START_AT pins the original kickoff time on later re-runs (wave releases);
  // RELEASE_WAVE says how many waves to have open (default 1 = Wave 1 only).
  // Without SEED_START_AT this is a prep seed, NOT kickoff: everything seeds
  // as "draft" (hidden + unsubmittable) even if RELEASE_WAVE asks for a wave
  // to be open. Seeding must never by itself open a challenge — doing so
  // (startDate = seed time, status "active") let participants solve minutes
  // after a prep seed, before any official announcement. To open, either
  // re-run at kickoff with SEED_START_AT=<kickoff> RELEASE_WAVE=<n>, or seed
  // now (draft) and POST /api/admin/challenges/activate {"wave": <n>} at
  // announcement time.
  const hasExplicitStart = Boolean(process.env.SEED_START_AT);
  const compStart = hasExplicitStart ? new Date(process.env.SEED_START_AT) : new Date();
  if (Number.isNaN(compStart.getTime())) throw new Error(`Invalid SEED_START_AT: ${process.env.SEED_START_AT}`);
  const releaseWave = Math.min(3, Math.max(1, parseInt(process.env.RELEASE_WAVE, 10) || 1));
  const compEnd = new Date(compStart.getTime() + 5 * 60 * 60 * 1000); // 5-hour window
  const all = [...othersChallenges(), ...namedChallenges()];
  let seeded = 0;
  for (const c of all) {
    const points = POINTS[c.title];
    if (!points) throw new Error(`No points configured for "${c.title}"`);
    const tier = tierFor(points);
    const wave = waveFor(c.title, tier);
    const startDate = new Date(compStart.getTime() + WAVE_START_MINUTES[wave] * 60 * 1000);
    await Challenge.findOneAndUpdate(
      { challengeId: slug(c.title) },
      {
        challengeId: slug(c.title),
        title: c.title,
        description: c.description,
        category: CATEGORY[c.title] || "",
        tier,
        basePoints: points,
        firstBloodBonus: fbFor(tier),
        speedBonusMultiplier: 1.2,
        status: hasExplicitStart && wave <= releaseWave ? "active" : "draft",
        startDate,
        endDate: compEnd,
        flagHash: hash(c.answer),
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    seeded += 1;
    console.log(`seeded: ${c.title} (${tier}, ${points} pts, wave ${wave}, ${hasExplicitStart && wave <= releaseWave ? "ACTIVE" : "draft"}, opens ${startDate.toISOString()})`);
  }
  console.log(`Done. ${seeded} challenges seeded. Kickoff: ${compStart.toISOString()}, ends: ${compEnd.toISOString()}, releaseWave: ${releaseWave}`);
  if (!hasExplicitStart) {
    console.log("WARNING: SEED_START_AT was not set, so all challenges seeded as draft (closed).");
    console.log('Open a wave at announcement time: POST /api/admin/challenges/activate {"wave": 1} (x-admin-key),');
    console.log("or re-run at kickoff with SEED_START_AT=<kickoff ISO> RELEASE_WAVE=<1|2|3>.");
  }
  await mongoose.disconnect();
})().catch(async (e) => {
  console.error(e);
  try { await mongoose.disconnect(); } catch (_) {}
  process.exit(1);
});
