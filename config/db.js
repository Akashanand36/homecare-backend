const dns = require("node:dns");
const mongoose = require("mongoose");

// Fix MongoDB Atlas SRV DNS resolution on this network.
dns.setServers([
  "1.1.1.1",
  "8.8.8.8",
]);

async function connectDatabase() {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    throw new Error("MONGODB_URI is missing");
  }

  await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 20000,
  });

  console.log("MongoDB connected successfully");
}

module.exports = connectDatabase;