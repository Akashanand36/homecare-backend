const mongoose = require("mongoose");

const emergencyRequestSchema = new mongoose.Schema(
  {
    userUid: { type: String, required: true, index: true },
    email: { type: String, trim: true },
    phone: { type: String, trim: true },
    note: { type: String, trim: true },
    location: {
      latitude: { type: Number },
      longitude: { type: Number },
    },
    status: { type: String, enum: ["new", "contacted", "closed"], default: "new" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("EmergencyRequest", emergencyRequestSchema);
