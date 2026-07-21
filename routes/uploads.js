const crypto = require("crypto");
const express = require("express");
const path = require("path");
const Booking = require("../models/Booking");
const supabase = require("../config/supabase");
const { requireAuth } = require("../middleware/auth");
const upload = require("../middleware/upload");

const router = express.Router();

const bucketName =
  process.env.SUPABASE_STORAGE_BUCKET || "medical-reports";

function userIsAdmin(user) {
  const emails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  return (
    user?.admin === true ||
    emails.includes(String(user?.email || "").toLowerCase())
  );
}

router.post(
  "/report",
  requireAuth,
  upload.single("report"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          message: "Select a report file",
        });
      }

      if (
        !process.env.SUPABASE_URL ||
        !process.env.SUPABASE_SERVICE_ROLE_KEY
      ) {
        return res.status(500).json({
          message: "Supabase Storage is not configured",
        });
      }

      const extension = path
        .extname(req.file.originalname || "")
        .toLowerCase()
        .slice(0, 10);

      const safeExtension = [
        ".pdf",
        ".jpg",
        ".jpeg",
        ".png",
      ].includes(extension)
        ? extension
        : "";

      const random = crypto.randomBytes(8).toString("hex");

      const storagePath =
        `medicalReports/${req.user.uid}/` +
        `${Date.now()}_${random}${safeExtension}`;

      const { error } = await supabase.storage
        .from(bucketName)
        .upload(storagePath, req.file.buffer, {
          contentType: req.file.mimetype,
          cacheControl: "0",
          upsert: false,
        });

      if (error) {
        console.error("Supabase upload failed:", error);
        return res.status(500).json({
          message: `Report upload failed: ${error.message}`,
        });
      }

      return res.status(201).json({ storagePath });
    } catch (error) {
      console.error("Report upload error:", error);

      return res.status(500).json({
        message: "Could not upload the report",
      });
    }
  }
);

router.get("/report/:bookingId", requireAuth, async (req, res) => {
  try {
    const booking = await Booking.findById(
      req.params.bookingId
    ).lean();

    if (!booking || !booking.reportPath) {
      return res.status(404).json({
        message: "Report not found",
      });
    }

    if (
      booking.userUid !== req.user.uid &&
      !userIsAdmin(req.user)
    ) {
      return res.status(403).json({
        message: "You cannot access this report",
      });
    }

    const { data, error } = await supabase.storage
      .from(bucketName)
      .createSignedUrl(booking.reportPath, 10 * 60);

    if (error || !data?.signedUrl) {
      console.error("Signed URL error:", error);

      return res.status(500).json({
        message: "Could not open the report",
      });
    }

    return res.json({
      url: data.signedUrl,
      expiresInSeconds: 600,
    });
  } catch (error) {
    console.error("Report access error:", error);

    return res.status(500).json({
      message: "Could not access the report",
    });
  }
});

module.exports = router;
