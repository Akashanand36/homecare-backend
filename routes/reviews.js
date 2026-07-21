const express = require("express");
const mongoose = require("mongoose");
const Booking = require("../models/Booking");
const Review = require("../models/Review");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.post("/", requireAuth, async (req, res) => {
  const { bookingId, rating, comment } = req.body;

  if (!mongoose.isValidObjectId(bookingId)) {
    return res.status(400).json({ message: "Invalid booking" });
  }

  const numericRating = Number(rating);

  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    return res.status(400).json({ message: "Rating must be from 1 to 5" });
  }

  const booking = await Booking.findOne({
    _id: bookingId,
    userUid: req.user.uid,
    status: "completed",
  });

  if (!booking) {
    return res.status(400).json({ message: "Only completed bookings can be reviewed" });
  }

  if (booking.reviewed) {
    return res.status(409).json({ message: "This booking has already been reviewed" });
  }

  const review = await Review.create({
    bookingId: booking._id,
    userUid: req.user.uid,
    rating: numericRating,
    comment: String(comment || "").trim().slice(0, 1000),
  });

  booking.reviewed = true;
  await booking.save();

  return res.status(201).json({ review });
});

router.get("/public", async (req, res) => {
  const reviews = await Review.find({ visible: true })
    .sort({ createdAt: -1 })
    .limit(50)
    .select("rating comment createdAt")
    .lean();

  res.json({ reviews });
});

module.exports = router;
