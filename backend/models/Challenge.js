const mongoose = require("mongoose");

const challengeSchema = new mongoose.Schema({
  challengeId: { type: String, required: true },
  title: { type: String, required: true },
  description: { type: String },
  tier: { type: String, enum: ["Bronze", "Silver", "Gold"], required: true },
  basePoints: { type: Number, required: true },
  firstBloodBonus: { type: Number, default: 0 },
  speedBonusMultiplier: { type: Number, default: 1.0 },
  difficultyLevel: { type: String },
  category: { type: String, default: "" },
  // SHA-256 hex of the exact flag/answer string. Never sent to clients
  // (select: false) and checked server-side on submission.
  flagHash: { type: String, select: false, default: null },
  status: { type: String, enum: ["draft", "active", "expired"], default: "draft" },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model("Challenge", challengeSchema);
