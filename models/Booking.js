const mongoose = require("mongoose");

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    note: { type: String, trim: true },
    changedBy: { type: String, trim: true },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    userUid: { type: String, required: true, index: true },
    userEmail: { type: String, trim: true, lowercase: true },
    patientName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },

    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Service", required: true },
    serviceSnapshot: {
      nameEn: { type: String, required: true },
      nameTa: { type: String },
    },

    providerType: { type: String, enum: ["doctor", "nurse"], required: true },
    requestedProviderId: { type: mongoose.Schema.Types.ObjectId, ref: "Provider", default: null },
    assignedProviderId: { type: mongoose.Schema.Types.ObjectId, ref: "Provider", default: null },

    appointmentAt: { type: Date, required: true, index: true },
    address: { type: String, required: true, trim: true },
    location: {
      latitude: { type: Number },
      longitude: { type: Number },
    },
    notes: { type: String, trim: true },
    reportPath: { type: String, trim: true },

    amountPaise: { type: Number, required: true, default: 10000, immutable: true },
    currency: { type: String, default: "INR", immutable: true },
    razorpayOrderId: { type: String, required: true, unique: true, index: true },
    razorpayPaymentId: { type: String, sparse: true, unique: true },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded"],
      default: "pending",
      index: true,
    },

    status: {
      type: String,
      enum: [
        "payment_pending",
        "pending_approval",
        "approved",
        "staff_assigned",
        "on_the_way",
        "in_progress",
        "completed",
        "rejected",
        "cancelled",
        "refunded"
      ],
      default: "payment_pending",
      index: true,
    },
    statusHistory: { type: [statusHistorySchema], default: [] },
    reviewed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Booking", bookingSchema);
