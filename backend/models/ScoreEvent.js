const mongoose = require("mongoose");

// Append-only record of every score change for a team.
// The points-vs-time graph is built from these events.
const scoreEventSchema = new mongoose.Schema({
  teamId: { type: String, ref: "Team", required: true, index: true },
  teamName: { type: String },
  deltaPoints: { type: Number, required: true }, // points gained/lost in this event
  totalPoints: { type: Number, required: true }, // team total AFTER this event
  reason: {
    type: String,
    enum: ["solve", "first-blood-bonus", "speed-bonus", "manual-adjustment", "seed"],
    default: "solve",
  },
  challengeId: { type: String, ref: "Challenge", default: null },
  occurredAt: { type: Date, default: Date.now, index: true },
}, { timestamps: true });

module.exports = mongoose.model("ScoreEvent", scoreEventSchema);
