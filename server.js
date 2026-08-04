require("dotenv").config();

const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const connectDatabase = require("./config/db");
const { notFound, errorHandler } = require("./middleware/errorHandler");

// Initialise Firebase Admin during startup.
require("./config/firebaseAdmin");

const app = express();
const port = Number(process.env.PORT || 5000);

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "*")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Origin is not allowed"));
    },
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  })
);

app.use(express.static(path.join(__dirname, "public"))); 

app.get("/", (req, res) => {
  res.redirect("/admin.html");
});
app.get("/health", (req, res) => {
  res.json({ ok: true, service: "Prema HomeCare API", time: new Date().toISOString() });
});

app.use("/api/users", require("./routes/users"));
app.use("/api", require("./routes/catalog"));
app.use("/api/payments", require("./routes/payments"));
app.use("/api/bookings", require("./routes/bookings"));
app.use("/api/uploads", require("./routes/uploads"));
app.use("/api/reviews", require("./routes/reviews"));
app.use("/api/offers", require("./routes/offers"));
app.use("/api/emergency", require("./routes/emergency"));
app.use("/api/admin", require("./routes/admin"));

app.use(notFound);
app.use(errorHandler);

connectDatabase()
  .then(() => {
    app.listen(port, "0.0.0.0", () => {
      console.log(`Prema HomeCare API running on port ${port}`);
      console.log(`Admin dashboard: http://localhost:${port}/admin.html`);
    });
  })
  .catch((error) => {
    console.error("Startup failed:", error);
    process.exit(1);
  });
