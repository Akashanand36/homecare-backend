const mongoose = require("mongoose");

const userProfileSchema = new mongoose.Schema(
  {
    firebaseUid: { type: String, required: true, unique: true, index: true },
    email: { type: String, trim: true, lowercase: true },
    name: { type: String, trim: true },
    phone: { type: String, trim: true },
    language: { type: String, enum: ["en", "ta"], default: "en" },
    lastActiveAt: {type: Date,default: Date.now,},
    pushTokens: { type: [String], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model("UserProfile", userProfileSchema);
