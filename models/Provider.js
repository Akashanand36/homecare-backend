const mongoose = require("mongoose");

const providerSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["doctor", "nurse"], required: true, index: true },
    name: { type: String, required: true, trim: true },
    qualification: { type: String, trim: true },
    specialisation: { type: String, trim: true },
    experienceYears: { type: Number, min: 0, default: 0 },
    languages: { type: [String], default: [] },
    rating: { type: Number, min: 0, max: 5, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Provider", providerSchema);
