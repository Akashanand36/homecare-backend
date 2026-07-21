const mongoose = require("mongoose");

const offerSchema = new mongoose.Schema(
  {
    titleEn: { type: String, required: true, trim: true },
    titleTa: { type: String, trim: true },
    descriptionEn: { type: String, required: true, trim: true },
    descriptionTa: { type: String, trim: true },
    couponCode: { type: String, trim: true, uppercase: true },
    startsAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Offer", offerSchema);
