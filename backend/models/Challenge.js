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
  status: { type: String, enum: ["draft", "active", "expired"], default: "draft" },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model("Challenge", challengeSchema);
