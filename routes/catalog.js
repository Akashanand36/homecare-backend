const express = require("express");
const Service = require("../models/Service");
const Provider = require("../models/Provider");

const router = express.Router();

router.get("/services", async (req, res) => {
  const services = await Service.find({ active: true }).sort({ sortOrder: 1, nameEn: 1 }).lean();
  res.json({ services });
});

router.get("/providers", async (req, res) => {
  const type = String(req.query.type || "").toLowerCase();
  const query = { active: true };

  if (["doctor", "nurse"].includes(type)) {
    query.type = type;
  }

  const providers = await Provider.find(query).sort({ rating: -1, name: 1 }).lean();
  res.json({ providers });
});

module.exports = router;
