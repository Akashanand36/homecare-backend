const crypto = require("crypto");
const express = require("express");
const path = require("path");
const Booking = require("../models/Booking");
const { storage } = require("../config/firebaseAdmin");
const { requireAuth } = require("../middleware/auth");
const upload = require("../middleware/upload");

const router = express.Router();

function userIsAdmin(user) {
  const emails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  return user?.admin === true || emails.includes(String(user?.email || "").toLowerCase());
}

router.post("/report", requireAuth, upload.single("report"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: "Select a report file" });
  }

  if (!process.env.FIREBASE_STORAGE_BUCKET) {
    return res.status(500).json({ message: "Firebase Storage bucket is not configured" });
  }

  const extension = path.extname(req.file.originalname || "").toLowerCase().slice(0, 10);
  const safeExtension = [".pdf", ".jpg", ".jpeg", ".png"].includes(extension) ? extension : "";
  const random = crypto.randomBytes(8).toString("hex");
  const storagePath = `medicalReports/${req.user.uid}/${Date.now()}_${random}${safeExtension}`;
  const file = storage.bucket().file(storagePath);

  await file.save(req.file.buffer, {
    resumable: false,
    validation: "md5",
    metadata: {
      contentType: req.file.mimetype,
      cacheControl: "private, max-age=0, no-store",
      metadata: {
        uploadedBy: req.user.uid,
        originalName: req.file.originalname.slice(0, 180),
      },
    },
  });

  return res.status(201).json({ storagePath });
});

router.get("/report/:bookingId", requireAuth, async (req, res) => {
  const booking = await Booking.findById(req.params.bookingId).lean();

  if (!booking || !booking.reportPath) {
    return res.status(404).json({ message: "Report not found" });
  }

  if (booking.userUid !== req.user.uid && !userIsAdmin(req.user)) {
    return res.status(403).json({ message: "You cannot access this report" });
  }

  const [url] = await storage.bucket().file(booking.reportPath).getSignedUrl({
    action: "read",
    expires: Date.now() + 10 * 60 * 1000,
  });

  return res.json({ url, expiresInSeconds: 600 });
});

module.exports = router;
