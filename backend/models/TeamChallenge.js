const mongoose = require("mongoose");

const teamChallengeSchema = new mongoose.Schema({
  teamId: { type: String, ref: "Teams", required: true },
  challengeId: { type: String, ref: "Challenges", required: true },
  submissionId: { type: String, default: null },
  status: { type: String, enum: ["submitted", "solved", "failed"], default: "submitted" },
  solvedAt: { type: Date, default: null },
  pointsAwarded: { type: Number, default: 0 },
  firstBlood: { type: Boolean, default: false },
  speedBonus: { type: Number, default: 0 },
  // Who actually submitted the solving flag (an individual participant)
  solvedByUserId: { type: String, default: null },
  solvedByName: { type: String, default: null },
  attempts: { type: Number, default: 0 },
  lastAttemptAt: { type: Date, default: null },
}, { timestamps: true });

module.exports = mongoose.model("TeamChallenge", teamChallengeSchema);
