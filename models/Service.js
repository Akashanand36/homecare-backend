const mongoose = require("mongoose");

const serviceSchema = new mongoose.Schema(
  {
    nameEn: { type: String, required: true, trim: true },
    nameTa: { type: String, trim: true },
    descriptionEn: { type: String, trim: true },
    descriptionTa: { type: String, trim: true },
    active: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Service", serviceSchema);
