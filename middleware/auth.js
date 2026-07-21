const { adminAuth } = require("../config/firebaseAdmin");

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const match = header.match(/^Bearer\s+(.+)$/i);

    if (!match) {
      return res.status(401).json({ message: "Authentication required" });
    }

    req.user = await adminAuth.verifyIdToken(match[1]);
    return next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired login" });
  }
}

function requireAdmin(req, res, next) {
  const allowedEmails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  const email = String(req.user?.email || "").toLowerCase();

  if (req.user?.admin === true || allowedEmails.includes(email)) {
    return next();
  }

  return res.status(403).json({ message: "Admin access required" });
}

module.exports = { requireAuth, requireAdmin };
