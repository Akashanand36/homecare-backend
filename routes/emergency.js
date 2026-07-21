const express = require("express");
const EmergencyRequest = require("../models/EmergencyRequest");
const UserProfile = require("../models/UserProfile");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.post("/", requireAuth, async (req, res) => {
  const profile = await UserProfile.findOne({ firebaseUid: req.user.uid }).lean();
  const latitude = Number(req.body.location?.latitude);
  const longitude = Number(req.body.location?.longitude);

  const request = await EmergencyRequest.create({
    userUid: req.user.uid,
    email: req.user.email || "",
    phone: String(req.body.phone || profile?.phone || "").trim().slice(0, 20),
    note: String(req.body.note || "Emergency request from mobile app").trim().slice(0, 500),
    location:
      Number.isFinite(latitude) && Number.isFinite(longitude)
        ? { latitude, longitude }
        : undefined,
  });

  return res.status(201).json({ request });
});

module.exports = router;
