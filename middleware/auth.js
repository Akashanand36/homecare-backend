const {
  adminAuth,
} = require("../config/firebaseAdmin");

async function requireAuth(
  req,
  res,
  next
) {
  try {
    const authorizationHeader =
      String(
        req.headers.authorization || ""
      ).trim();

    const match =
      authorizationHeader.match(
        /^Bearer\s+(.+)$/i
      );

    if (!match?.[1]) {
      return res.status(401).json({
        message:
          "Authentication required",
      });
    }

    const idToken = match[1].trim();

    /*
     * The second parameter enables revoked-token
     * checking. Deleted and disabled user sessions
     * will also be rejected.
     */
    const decodedToken =
      await adminAuth.verifyIdToken(
        idToken,
        true
      );

    req.user = decodedToken;

    return next();
  } catch (error) {
    console.warn(
      "Authentication rejected:",
      error?.code || "unknown"
    );

    return res.status(401).json({
      message:
        "Invalid or expired login",
    });
  }
}

function requireAdmin(
  req,
  res,
  next
) {
  if (!req.user) {
    return res.status(401).json({
      message:
        "Authentication required",
    });
  }

  const allowedEmails = String(
    process.env.ADMIN_EMAILS || ""
  )
    .split(",")
    .map((email) =>
      email.trim().toLowerCase()
    )
    .filter(Boolean);

  const userEmail = String(
    req.user.email || ""
  )
    .trim()
    .toLowerCase();

  const hasAdminClaim =
    req.user.admin === true;

  const hasAllowedEmail =
    userEmail.length > 0 &&
    allowedEmails.includes(userEmail);

  if (
    hasAdminClaim ||
    hasAllowedEmail
  ) {
    return next();
  }

  return res.status(403).json({
    message:
      "Admin access required",
  });
}

module.exports = {
  requireAuth,
  requireAdmin,
};