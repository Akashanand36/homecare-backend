const express = require("express");
const Offer = require("../models/Offer");

const router = express.Router();

router.get("/", async (req, res) => {
  const now = new Date();
  const offers = await Offer.find({
    active: true,
    startsAt: { $lte: now },
    expiresAt: { $gte: now },
  })
    .sort({ startsAt: -1 })
    .lean();

  res.json({ offers });
});

module.exports = router;
