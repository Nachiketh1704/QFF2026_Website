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
  "Return to Sender": 150,
  "Shor's Receipt": 150,
  "Entangled Footprints": 200,
  "The Whispering Oracle": 200,
  "Grover's Vault": 250,
  "The Fifth Seat": 250,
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
  "Return to Sender": "Protocols",
  "Shor's Receipt": "Algorithms",
  "Entangled Footprints": "OSINT",
  "The Whispering Oracle": "Algorithms",
  "Grover's Vault": "Algorithms",
  "The Fifth Seat": "OSINT",
  "Eve Was Bored": "Protocols",
  "Syndrome Speak": "QEC",
  "Simon Says": "Algorithms",
  "Ghost in the Fourier Basis": "Algorithms",
  "Quantum Ghost": "Forensics",
  "Schrödinger's Box": "Pwn",
  Mishear: "QML",
};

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
    { title: "Entangled Footprints", folder: "Entangled Footprints", flagFile: "flag.txt" },
    { title: "Quantum Ghost", folder: "Quantum Ghost", flagFile: "flag.txt" },
    { title: "Schrödinger's Box", folder: "Schrödinger's Box", flagFile: "falg.txt" },
    { title: "The Fifth Seat", folder: "The Fifth Seat", flagFile: "flag.txt" },
  ];
  const out = defs.map((d) => ({
    title: d.title,
    description: read("challenges", d.folder, "chall.txt"),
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
  const now = Date.now();
  const startDate = new Date(now - 60 * 60 * 1000);
  const endDate = new Date(now + 30 * 24 * 60 * 60 * 1000);
  const all = [...othersChallenges(), ...namedChallenges()];
  let seeded = 0;
  for (const c of all) {
    const points = POINTS[c.title];
    if (!points) throw new Error(`No points configured for "${c.title}"`);
    const tier = tierFor(points);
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
        status: "active",
        startDate,
        endDate,
        flagHash: hash(c.answer),
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    seeded += 1;
    console.log(`seeded: ${c.title} (${tier}, ${points} pts)`);
  }
  console.log(`Done. ${seeded} challenges seeded.`);
  await mongoose.disconnect();
})().catch(async (e) => {
  console.error(e);
  try { await mongoose.disconnect(); } catch (_) {}
  process.exit(1);
});
