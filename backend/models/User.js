const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  userId: { type: String, unique: true, index: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  // Optional until participants get login accounts; registrations don't set passwords.
  passwordHash: { type: String, default: null },
  phone: { type: String, trim: true },
  role: { type: String, enum: ["captain", "member", "user"], default: "member" },
  teamId: { type: String, ref: "Team", default: null },
  registrationId: { type: String, ref: "Registration", default: null },
  joinedAt: { type: Date, default: Date.now },
  progress: { type: Number, default: 0 },
}, { timestamps: true });

module.exports = mongoose.model("User", userSchema);
