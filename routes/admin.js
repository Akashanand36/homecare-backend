const express = require("express");
const mongoose = require("mongoose");

const Booking = require("../models/Booking");
const EmergencyRequest = require("../models/EmergencyRequest");
const Offer = require("../models/Offer");
const Provider = require("../models/Provider");
const Service = require("../models/Service");
const UserProfile = require("../models/UserProfile");

const {
  requireAuth,
  requireAdmin,
} = require("../middleware/auth");

const {
  sendPushToUser,
} = require("../services/push");

const {
  adminAuth,
} = require("../config/firebaseAdmin");

const router = express.Router();

/*
 * Every route in this file requires:
 * 1. A valid Firebase login token
 * 2. An admin email or admin custom claim
 */
router.use(requireAuth, requireAdmin);

const allowedStatuses = new Set([
  "pending_approval",
  "approved",
  "staff_assigned",
  "on_the_way",
  "in_progress",
  "completed",
  "rejected",
  "cancelled",
  "refunded",
]);

const statusMessages = {
  approved:
    "Your appointment has been approved.",

  staff_assigned:
    "A care provider has been assigned to your appointment.",

  on_the_way:
    "Your care provider is on the way.",

  in_progress:
    "Your home-care service is now in progress.",

  completed:
    "Your home-care appointment is complete.",

  rejected:
    "Your appointment was not approved. Please contact Prema's HomeCare.",

  cancelled:
    "Your appointment has been cancelled.",

  refunded:
    "Your booking fee has been marked as refunded.",
};

/* =========================================================
   FIREBASE CUSTOMER HELPERS
========================================================= */

async function listAllFirebaseUsers() {
  const users = [];
  let pageToken;

  do {
    const result = await adminAuth.listUsers(
      1000,
      pageToken
    );

    users.push(...result.users);

    pageToken = result.pageToken;
  } while (pageToken);

  return users;
}

function getAdminEmails() {
  return new Set(
    String(process.env.ADMIN_EMAILS || "")
      .split(",")
      .map((email) =>
        email.trim().toLowerCase()
      )
      .filter(Boolean)
  );
}

/* =========================================================
   REGISTERED CUSTOMERS
========================================================= */

router.get("/users", async (req, res) => {
  const firebaseUsers =
    await listAllFirebaseUsers();

  const firebaseUids = firebaseUsers.map(
    (firebaseUser) => firebaseUser.uid
  );

  const profiles = firebaseUids.length
    ? await UserProfile.find({
        firebaseUid: {
          $in: firebaseUids,
        },
      }).lean()
    : [];

  const profileByUid = new Map(
    profiles.map((profile) => [
      profile.firebaseUid,
      profile,
    ])
  );

  const adminEmails = getAdminEmails();

  const users = firebaseUsers
    .filter((firebaseUser) => {
      const email = String(
        firebaseUser.email || ""
      )
        .trim()
        .toLowerCase();

      const isAdminEmail =
        adminEmails.has(email);

      const isAdminClaim =
        firebaseUser.customClaims?.admin === true;

      return !isAdminEmail && !isAdminClaim;
    })
    .map((firebaseUser) => {
      const profile = profileByUid.get(
        firebaseUser.uid
      );

      const providers = Array.isArray(
        firebaseUser.providerData
      )
        ? firebaseUser.providerData.map(
            (provider) => provider.providerId
          )
        : [];

      return {
        uid: firebaseUser.uid,

        name:
          profile?.name ||
          firebaseUser.displayName ||
          "Customer",

        email:
          profile?.email ||
          firebaseUser.email ||
          "",

        phone:
          profile?.phone ||
          firebaseUser.phoneNumber ||
          "",

        language:
          profile?.language || "en",

        emailVerified: Boolean(
          firebaseUser.emailVerified
        ),

        disabled: Boolean(
          firebaseUser.disabled
        ),

        providers,

        registeredAt:
          firebaseUser.metadata?.creationTime ||
          null,

        lastLoginAt:
          firebaseUser.metadata?.lastSignInTime ||
          null,

        lastRefreshAt:
          firebaseUser.metadata?.lastRefreshTime ||
          null,

        profileCreatedAt:
          profile?.createdAt || null,

        profileUpdatedAt:
          profile?.updatedAt || null,
      };
    })
    .sort((firstUser, secondUser) => {
      const firstTime = new Date(
        firstUser.registeredAt || 0
      ).getTime();

      const secondTime = new Date(
        secondUser.registeredAt || 0
      ).getTime();

      return secondTime - firstTime;
    });

  return res.json({
    total: users.length,
    users,
  });
});

/* =========================================================
   BOOKINGS
========================================================= */

router.get("/bookings", async (req, res) => {
  const query = {};

  const requestedStatus = String(
    req.query.status || ""
  ).trim();

  if (
    requestedStatus &&
    allowedStatuses.has(requestedStatus)
  ) {
    query.status = requestedStatus;
  }

  const bookings = await Booking.find(query)
    .populate(
      "requestedProviderId",
      "name qualification specialisation type"
    )
    .populate(
      "assignedProviderId",
      "name qualification specialisation type"
    )
    .sort({
      createdAt: -1,
    })
    .limit(500)
    .lean();

  return res.json({
    total: bookings.length,
    bookings,
  });
});

router.patch(
  "/bookings/:id/status",
  async (req, res) => {
    const status = String(
      req.body.status || ""
    ).trim();

    const note = String(
      req.body.note || ""
    )
      .trim()
      .slice(0, 500);

    const assignedProviderId = String(
      req.body.assignedProviderId || ""
    ).trim();

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid booking ID",
      });
    }

    if (!allowedStatuses.has(status)) {
      return res.status(400).json({
        message: "Invalid booking status",
      });
    }

    const booking = await Booking.findById(
      req.params.id
    );

    if (!booking) {
      return res.status(404).json({
        message: "Booking not found",
      });
    }

    const paidStatuses = [
      "approved",
      "staff_assigned",
      "on_the_way",
      "in_progress",
      "completed",
    ];

    if (
      paidStatuses.includes(status) &&
      booking.paymentStatus !== "paid"
    ) {
      return res.status(400).json({
        message:
          "Unpaid booking cannot be approved or completed",
      });
    }

    if (assignedProviderId) {
      if (
        !mongoose.isValidObjectId(
          assignedProviderId
        )
      ) {
        return res.status(400).json({
          message: "Invalid provider ID",
        });
      }

      const provider = await Provider.findOne({
        _id: assignedProviderId,
        type: booking.providerType,
        active: true,
      });

      if (!provider) {
        return res.status(404).json({
          message:
            "Provider was not found or is unavailable",
        });
      }

      booking.assignedProviderId =
        provider._id;

      booking.status =
        status === "approved"
          ? "staff_assigned"
          : status;
    } else {
      booking.status = status;
    }

    if (booking.status === "refunded") {
      booking.paymentStatus = "refunded";
    }

    if (!Array.isArray(booking.statusHistory)) {
      booking.statusHistory = [];
    }

    booking.statusHistory.push({
      status: booking.status,
      note,
      changedBy:
        req.user.email ||
        req.user.uid ||
        "admin",
      changedAt: new Date(),
    });

    await booking.save();

    const notificationMessage =
      statusMessages[booking.status] ||
      "Your appointment status was updated.";

    sendPushToUser(
      booking.userUid,
      "Appointment update",
      notificationMessage,
      {
        bookingId:
          booking._id.toString(),

        status:
          booking.status,
      }
    ).catch((error) => {
      console.warn(
        "Push notification failed:",
        error.message
      );
    });

    return res.json({
      message:
        "Booking status updated successfully",

      booking,
    });
  }
);

/* =========================================================
   EMERGENCY REQUESTS
========================================================= */

router.get(
  "/emergencies",
  async (req, res) => {
    const requests =
      await EmergencyRequest.find()
        .sort({
          createdAt: -1,
        })
        .limit(300)
        .lean();

    return res.json({
      total: requests.length,
      requests,
    });
  }
);

router.patch(
  "/emergencies/:id",
  async (req, res) => {
    if (
      !mongoose.isValidObjectId(req.params.id)
    ) {
      return res.status(400).json({
        message: "Invalid emergency request ID",
      });
    }

    const status = String(
      req.body.status || ""
    ).trim();

    const allowedEmergencyStatuses = [
      "new",
      "contacted",
      "closed",
    ];

    if (
      !allowedEmergencyStatuses.includes(
        status
      )
    ) {
      return res.status(400).json({
        message: "Invalid emergency status",
      });
    }

    const emergencyRequest =
      await EmergencyRequest.findByIdAndUpdate(
        req.params.id,
        {
          $set: {
            status,
          },
        },
        {
          new: true,
          runValidators: true,
        }
      );

    if (!emergencyRequest) {
      return res.status(404).json({
        message:
          "Emergency request not found",
      });
    }

    return res.json({
      message:
        "Emergency request updated successfully",

      request: emergencyRequest,
    });
  }
);

/* =========================================================
   OFFERS
========================================================= */

router.post("/offers", async (req, res) => {
  const titleEn = String(
    req.body.titleEn || ""
  ).trim();

  const titleTa = String(
    req.body.titleTa || ""
  ).trim();

  const descriptionEn = String(
    req.body.descriptionEn || ""
  ).trim();

  const descriptionTa = String(
    req.body.descriptionTa || ""
  ).trim();

  const couponCode = String(
    req.body.couponCode || ""
  )
    .trim()
    .toUpperCase();

  const startsAt = new Date(
    req.body.startsAt
  );

  const expiresAt = new Date(
    req.body.expiresAt
  );

  if (
    !titleEn ||
    !descriptionEn ||
    Number.isNaN(startsAt.getTime()) ||
    Number.isNaN(expiresAt.getTime()) ||
    expiresAt <= startsAt
  ) {
    return res.status(400).json({
      message:
        "Complete all required offer details correctly",
    });
  }

  const offer = await Offer.create({
    titleEn,
    titleTa,
    descriptionEn,
    descriptionTa,
    couponCode,
    startsAt,
    expiresAt,

    active:
      req.body.active !== false &&
      req.body.active !== "false",
  });

  return res.status(201).json({
    message: "Offer published successfully",
    offer,
  });
});

/* =========================================================
   SERVICES
========================================================= */

router.post(
  "/services",
  async (req, res) => {
    const nameEn = String(
      req.body.nameEn || ""
    ).trim();

    const nameTa = String(
      req.body.nameTa || ""
    ).trim();

    const descriptionEn = String(
      req.body.descriptionEn || ""
    ).trim();

    const descriptionTa = String(
      req.body.descriptionTa || ""
    ).trim();

    const sortOrder = Number(
      req.body.sortOrder || 0
    );

    if (!nameEn) {
      return res.status(400).json({
        message:
          "English service name is required",
      });
    }

    const service = await Service.create({
      nameEn,
      nameTa,
      descriptionEn,
      descriptionTa,

      sortOrder:
        Number.isFinite(sortOrder)
          ? sortOrder
          : 0,

      active:
        req.body.active !== false &&
        req.body.active !== "false",
    });

    return res.status(201).json({
      message:
        "Service created successfully",

      service,
    });
  }
);

/* =========================================================
   DOCTORS AND NURSES
========================================================= */

router.post(
  "/providers",
  async (req, res) => {
    const type = String(
      req.body.type || ""
    ).trim();

    const name = String(
      req.body.name || ""
    ).trim();

    const qualification = String(
      req.body.qualification || ""
    ).trim();

    const specialisation = String(
      req.body.specialisation || ""
    ).trim();

    const experienceYears = Math.max(
      0,
      Number(req.body.experienceYears || 0)
    );

    const languages = Array.isArray(
      req.body.languages
    )
      ? req.body.languages
          .map((language) =>
            String(language).trim()
          )
          .filter(Boolean)
      : [];

    if (
      !["doctor", "nurse"].includes(type)
    ) {
      return res.status(400).json({
        message:
          "Provider type must be doctor or nurse",
      });
    }

    if (!name) {
      return res.status(400).json({
        message: "Provider name is required",
      });
    }

    const provider = await Provider.create({
      type,
      name,
      qualification,
      specialisation,
      experienceYears:
        Number.isFinite(experienceYears)
          ? experienceYears
          : 0,

      languages,

      active:
        req.body.active !== false &&
        req.body.active !== "false",
    });

    return res.status(201).json({
      message:
        "Provider created successfully",

      provider,
    });
  }
);

module.exports = router;