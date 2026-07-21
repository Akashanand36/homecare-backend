const express = require("express");
const UserProfile = require("../models/UserProfile");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.post("/sync", requireAuth, async (req, res) => {
  const name = String(req.body.name || req.user.name || "").trim().slice(0, 100);
  const email = String(req.body.email || req.user.email || "").trim().toLowerCase();

  const profile = await UserProfile.findOneAndUpdate(
    { firebaseUid: req.user.uid },
    {
      $set: { name, email, lastActiveAt: new Date(), },
      $setOnInsert: { firebaseUid: req.user.uid },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  res.json({ profile });
});

router.post("/push-token", requireAuth, async (req, res) => {
  const token = String(req.body.token || "").trim();

  if (!/^(ExponentPushToken|ExpoPushToken)\[.+\]$/.test(token)) {
    return res.status(400).json({ message: "Invalid Expo push token" });
  }

  await UserProfile.findOneAndUpdate(
    { firebaseUid: req.user.uid },
    {
      $setOnInsert: {
        firebaseUid: req.user.uid,
        email: req.user.email || "",
        name: req.user.name || "",
      },
      $addToSet: { pushTokens: token },
    },
    { upsert: true }
  );

  return res.json({ saved: true });
});

module.exports = router;
