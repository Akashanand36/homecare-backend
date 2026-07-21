const crypto = require("crypto");
const express = require("express");
const Razorpay = require("razorpay");
const mongoose = require("mongoose");
const Booking = require("../models/Booking");
const Service = require("../models/Service");
const Provider = require("../models/Provider");
const { requireAuth } = require("../middleware/auth");
const { sendPushToUser } = require("../services/push");

const router = express.Router();

const BOOKING_FEE_PAISE = 10000;
const CURRENCY = "INR";

function razorpayClient() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    const error = new Error("Razorpay keys are not configured");
    error.status = 500;
    throw error;
  }

  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
}

function safeEqualHex(left, right) {
  if (!left || !right) return false;

  const a = Buffer.from(left, "hex");
  const b = Buffer.from(right, "hex");

  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

router.post("/create-order", requireAuth, async (req, res) => {
  const {
    serviceId,
    providerType,
    providerId,
    patientName,
    phone,
    appointmentAt,
    address,
    location,
    notes,
    reportPath,
  } = req.body;

  if (!mongoose.isValidObjectId(serviceId)) {
    return res.status(400).json({ message: "Select a valid service" });
  }

  if (!["doctor", "nurse"].includes(providerType)) {
    return res.status(400).json({ message: "Select doctor or nurse" });
  }

  const appointmentDate = new Date(appointmentAt);

  if (Number.isNaN(appointmentDate.getTime()) || appointmentDate.getTime() <= Date.now()) {
    return res.status(400).json({ message: "Appointment must be in the future" });
  }

  if (!String(patientName || "").trim() || !String(phone || "").trim() || !String(address || "").trim()) {
    return res.status(400).json({ message: "Patient name, phone and address are required" });
  }

  if (reportPath && !String(reportPath).startsWith(`medicalReports/${req.user.uid}/`)) {
    return res.status(400).json({ message: "Invalid medical-report path" });
  }

  const service = await Service.findOne({ _id: serviceId, active: true }).lean();

  if (!service) {
    return res.status(404).json({ message: "Service is unavailable" });
  }

  let provider = null;

  if (providerId) {
    if (!mongoose.isValidObjectId(providerId)) {
      return res.status(400).json({ message: "Invalid provider" });
    }

    provider = await Provider.findOne({
      _id: providerId,
      type: providerType,
      active: true,
    }).lean();

    if (!provider) {
      return res.status(404).json({ message: "Selected provider is unavailable" });
    }
  }

  const receipt = `phc_${Date.now()}_${crypto.randomBytes(2).toString("hex")}`;
  const razorpay = razorpayClient();
  const order = await razorpay.orders.create({
    amount: BOOKING_FEE_PAISE,
    currency: CURRENCY,
    receipt,
    notes: {
      purpose: "Prema HomeCare appointment booking",
      firebaseUid: req.user.uid,
    },
  });

  const booking = await Booking.create({
    userUid: req.user.uid,
    userEmail: req.user.email || "",
    patientName: String(patientName).trim().slice(0, 120),
    phone: String(phone).trim().slice(0, 20),
    serviceId: service._id,
    serviceSnapshot: {
      nameEn: service.nameEn,
      nameTa: service.nameTa || "",
    },
    providerType,
    requestedProviderId: provider?._id || null,
    appointmentAt: appointmentDate,
    address: String(address).trim().slice(0, 500),
    location:
      Number.isFinite(Number(location?.latitude)) && Number.isFinite(Number(location?.longitude))
        ? {
            latitude: Number(location.latitude),
            longitude: Number(location.longitude),
          }
        : undefined,
    notes: String(notes || "").trim().slice(0, 1000),
    reportPath: String(reportPath || "").trim(),
    amountPaise: BOOKING_FEE_PAISE,
    currency: CURRENCY,
    razorpayOrderId: order.id,
    paymentStatus: "pending",
    status: "payment_pending",
    statusHistory: [
      {
        status: "payment_pending",
        note: "Razorpay order created",
        changedBy: req.user.uid,
      },
    ],
  });

  res.status(201).json({
    bookingId: booking._id.toString(),
    keyId: process.env.RAZORPAY_KEY_ID,
    orderId: order.id,
    amount: BOOKING_FEE_PAISE,
    currency: CURRENCY,
    patientName: booking.patientName,
    phone: booking.phone,
    email: req.user.email || "",
  });
});

router.post("/verify", requireAuth, async (req, res) => {
  const {
    bookingId,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
  } = req.body;

  if (!mongoose.isValidObjectId(bookingId)) {
    return res.status(400).json({ message: "Invalid booking ID" });
  }

  const booking = await Booking.findOne({ _id: bookingId, userUid: req.user.uid });

  if (!booking) {
    return res.status(404).json({ message: "Booking not found" });
  }

  if (booking.paymentStatus === "paid") {
    return res.json({ verified: true, booking });
  }

  if (booking.razorpayOrderId !== razorpayOrderId) {
    return res.status(400).json({ message: "Payment order does not match booking" });
  }

  const expectedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

  if (!safeEqualHex(expectedSignature, razorpaySignature)) {
    return res.status(400).json({ message: "Payment signature verification failed" });
  }

  const razorpay = razorpayClient();
  const payment = await razorpay.payments.fetch(razorpayPaymentId);

  if (
    payment.order_id !== booking.razorpayOrderId ||
    Number(payment.amount) !== BOOKING_FEE_PAISE ||
    payment.currency !== CURRENCY ||
    !["authorized", "captured"].includes(payment.status)
  ) {
    return res.status(400).json({ message: "Payment details could not be verified" });
  }

  booking.razorpayPaymentId = razorpayPaymentId;
  booking.paymentStatus = "paid";
  booking.status = "pending_approval";
  booking.statusHistory.push({
    status: "pending_approval",
    note: "₹100 payment verified",
    changedBy: req.user.uid,
  });
  await booking.save();

  sendPushToUser(
    booking.userUid,
    "Payment successful",
    "Your appointment is now pending admin approval.",
    { bookingId: booking._id.toString() }
  ).catch(console.warn);

  return res.json({ verified: true, booking });
});

module.exports = router;
