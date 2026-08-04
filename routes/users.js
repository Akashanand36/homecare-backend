const express = require("express");

const UserProfile = require(
  "../models/UserProfile"
);
const Booking = require(
  "../models/Booking"
);
const Review = require(
  "../models/Review"
);
const EmergencyRequest = require(
  "../models/EmergencyRequest"
);

const supabase = require(
  "../config/supabase"
);

const {
  adminAuth,
} = require("../config/firebaseAdmin");

const {
  requireAuth,
} = require("../middleware/auth");

const router = express.Router();

const bucketName =
  process.env.SUPABASE_STORAGE_BUCKET ||
  "medical-reports";

/*
 * Delete all medical reports belonging
 * to a particular Firebase user.
 */
async function deleteUserReports(
  firebaseUid
) {
  const folderPath =
    `medicalReports/${firebaseUid}`;

  const filePaths = [];
  const limit = 100;
  let offset = 0;

  while (true) {
    const { data, error } =
      await supabase.storage
        .from(bucketName)
        .list(folderPath, {
          limit,
          offset,
          sortBy: {
            column: "name",
            order: "asc",
          },
        });

    if (error) {
      throw new Error(
        `Could not list medical reports: ${error.message}`
      );
    }

    const files = (data || [])
      .filter(
        (item) =>
          item?.id &&
          item?.name
      )
      .map(
        (item) =>
          `${folderPath}/${item.name}`
      );

    filePaths.push(...files);

    if (
      !data ||
      data.length < limit
    ) {
      break;
    }

    offset += limit;
  }

  /*
   * Delete reports in batches.
   */
  for (
    let index = 0;
    index < filePaths.length;
    index += 100
  ) {
    const batch = filePaths.slice(
      index,
      index + 100
    );

    const { error } =
      await supabase.storage
        .from(bucketName)
        .remove(batch);

    if (error) {
      throw new Error(
        `Could not delete medical reports: ${error.message}`
      );
    }
  }

  return filePaths.length;
}

/*
 * Create or update user profile.
 *
 * POST /api/users/sync
 */
router.post(
  "/sync",
  requireAuth,
  async (req, res) => {
    const name = String(
      req.body.name ||
      req.user.name ||
      ""
    )
      .trim()
      .slice(0, 100);

    const email = String(
      req.body.email ||
      req.user.email ||
      ""
    )
      .trim()
      .toLowerCase();

    const profile =
      await UserProfile.findOneAndUpdate(
        {
          firebaseUid:
            req.user.uid,
        },
        {
          $set: {
            name,
            email,
            lastActiveAt:
              new Date(),
          },

          $setOnInsert: {
            firebaseUid:
              req.user.uid,
          },
        },
        {
          upsert: true,
          new: true,
          setDefaultsOnInsert: true,
        }
      );

    return res.json({
      profile,
    });
  }
);

/*
 * Save Expo push token.
 *
 * POST /api/users/push-token
 */
router.post(
  "/push-token",
  requireAuth,
  async (req, res) => {
    const token = String(
      req.body.token || ""
    ).trim();

    if (
      !/^(ExponentPushToken|ExpoPushToken)\[.+\]$/.test(
        token
      )
    ) {
      return res
        .status(400)
        .json({
          message:
            "Invalid Expo push token",
        });
    }

    await UserProfile.findOneAndUpdate(
      {
        firebaseUid:
          req.user.uid,
      },
      {
        $setOnInsert: {
          firebaseUid:
            req.user.uid,

          email:
            req.user.email || "",

          name:
            req.user.name || "",
        },

        $addToSet: {
          pushTokens: token,
        },
      },
      {
        upsert: true,
      }
    );

    return res.json({
      saved: true,
    });
  }
);

/*
 * Permanently delete signed-in user.
 *
 * DELETE /api/users/me
 */
router.delete(
  "/me",
  requireAuth,
  async (req, res, next) => {
    const firebaseUid =
      req.user.uid;

    try {
      /*
       * 1. Delete medical reports
       * from Supabase.
       */
      const deletedReports =
        await deleteUserReports(
          firebaseUid
        );

      /*
       * 2. Delete MongoDB data.
       */
      const [
        profileResult,
        bookingResult,
        reviewResult,
        emergencyResult,
      ] = await Promise.all([
        UserProfile.deleteMany({
          firebaseUid,
        }),

        Booking.deleteMany({
          userUid: firebaseUid,
        }),

        Review.deleteMany({
          userUid: firebaseUid,
        }),

        EmergencyRequest.deleteMany({
          userUid: firebaseUid,
        }),
      ]);

      /*
       * 3. Delete Firebase
       * Authentication user.
       */
      try {
        await adminAuth.deleteUser(
          firebaseUid
        );
      } catch (error) {
        /*
         * Ignore only if Firebase user
         * was already deleted.
         */
        if (
          error?.code !==
          "auth/user-not-found"
        ) {
          throw error;
        }
      }

      return res.json({
        deleted: true,

        message:
          "Your account and associated data have been permanently deleted.",

        deletedData: {
          profiles:
            profileResult.deletedCount,

          bookings:
            bookingResult.deletedCount,

          reviews:
            reviewResult.deletedCount,

          emergencyRequests:
            emergencyResult.deletedCount,

          medicalReports:
            deletedReports,
        },
      });
    } catch (error) {
      console.error(
        "Account deletion failed:",
        error
      );

      error.status = 500;
      error.message =
        "Your account could not be deleted. Please try again.";

      return next(error);
    }
  }
);

module.exports = router;