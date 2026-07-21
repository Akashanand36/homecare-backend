const UserProfile = require("../models/UserProfile");

function isExpoToken(token) {
  return typeof token === "string" && /^(ExponentPushToken|ExpoPushToken)\[.+\]$/.test(token);
}

async function sendPushToUser(userUid, title, body, data = {}) {
  const profile = await UserProfile.findOne({ firebaseUid: userUid }).lean();
  const tokens = (profile?.pushTokens || []).filter(isExpoToken);

  if (!tokens.length) return;

  const messages = tokens.map((to) => ({
    to,
    sound: "default",
    title,
    body,
    data,
    channelId: "appointments",
  }));

  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Accept-Encoding": "gzip, deflate",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(messages),
  });

  if (!response.ok) {
    console.warn("Expo push failed:", response.status, await response.text());
  }
}

module.exports = { sendPushToUser };
