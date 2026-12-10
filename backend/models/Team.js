const mongoose = require("mongoose");

const teamSchema = new mongoose.Schema({
  teamId: { type: String, required: true, unique: true, index: true },
  name: { type: String, required: true, trim: true },
  description: { type: String },
  createdAt: { type: Date, default: Date.now },
  status: { type: String, enum: ["active", "inactive"], default: "active" },
  ownerUserId: { type: String, ref: "User", default: null },
  captainEmail: { type: String, trim: true, lowercase: true },
  memberCount: { type: Number, default: 1 },
  totalPoints: { type: Number, default: 0 },
  registrationId: { type: String, ref: "Registration", default: null },
}, { timestamps: true });

module.exports = mongoose.model("Team", teamSchema);
