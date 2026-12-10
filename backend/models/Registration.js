const mongoose = require("mongoose");

const memberSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true, lowercase: true },
  phone: { type: String, trim: true },
}, { _id: false });

const registrationSchema = new mongoose.Schema({
  registrationId: { type: String, required: true, unique: true, index: true },

  // Team
  teamName: { type: String, required: true, unique: true, trim: true },
  teamId: { type: String, ref: "Team", default: null },

  // Captain (team lead)
  captainName: { type: String, required: true, trim: true },
  captainEmail: { type: String, required: true, unique: true, trim: true, lowercase: true },
  captainPhone: { type: String, required: true, trim: true },

  // Members (excluding captain)
  members: { type: [memberSchema], default: [] },
  memberCount: { type: Number, default: 1 }, // captain + members

  status: {
    type: String,
    enum: ["registered", "confirmed", "waitlisted", "cancelled"],
    default: "registered",
  },
  source: { type: String, default: "website" },
  registeredAt: { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model("Registration", registrationSchema);
