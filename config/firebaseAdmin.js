const {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
} = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getStorage } = require("firebase-admin/storage");

function createCredential() {
  const encoded = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;

  if (!encoded) {
    return applicationDefault();
  }

  try {
    const json = Buffer.from(encoded, "base64").toString("utf8");
    return cert(JSON.parse(json));
  } catch (error) {
    throw new Error(`Invalid FIREBASE_SERVICE_ACCOUNT_BASE64: ${error.message}`);
  }
}

const firebaseApp = getApps().length
  ? getApps()[0]
  : initializeApp({
      credential: createCredential(),
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
    });

const adminAuth = getAuth(firebaseApp);
const storage = getStorage(firebaseApp);

module.exports = { firebaseApp, adminAuth, storage };
