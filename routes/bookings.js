const express = require("express");
const Booking = require("../models/Booking");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.get("/my", requireAuth, async (req, res) => {
  const bookings = await Booking.find({ userUid: req.user.uid })
    .populate("requestedProviderId", "name qualification specialisation type")
    .populate("assignedProviderId", "name qualification specialisation type")
    .sort({ createdAt: -1 })
    .lean();

  res.json({ bookings });
});

router.get("/:id", requireAuth, async (req, res) => {
  const booking = await Booking.findOne({ _id: req.params.id, userUid: req.user.uid })
    .populate("requestedProviderId", "name qualification specialisation type")
    .populate("assignedProviderId", "name qualification specialisation type")
    .lean();

  if (!booking) {
    return res.status(404).json({ message: "Booking not found" });
  }

  return res.json({ booking });
});

module.exports = router;
