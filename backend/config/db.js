const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

// Load env from backend/.env and the repo-root .env (backend/.env wins for
// duplicate keys; dotenv never overrides vars already set in the shell).
// Either file alone is enough — the usual setup is just the repo-root .env
// with db_username, db_password and ADMIN_KEY.
(function loadEnv() {
  const candidates = [
    path.join(__dirname, "..", ".env"),
    path.join(__dirname, "..", "..", ".env"),
  ];
  let loaded = false;
  for (const file of candidates) {
    if (fs.existsSync(file)) {
      require("dotenv").config({ path: file });
      loaded = true;
    }
  }
  if (!loaded) require("dotenv").config();
})();

function getMongoUri() {
  if (process.env.MONGODB_URI) return process.env.MONGODB_URI;
  const user = encodeURIComponent(process.env.db_username || "");
  const pass = encodeURIComponent(process.env.db_password || "");
  const host = process.env.MONGODB_HOST || "cluster0.iinautj.mongodb.net";
  return `mongodb+srv://${user}:${pass}@${host}/?retryWrites=true&w=majority`;
}

async function connectDB() {
  await mongoose.connect(getMongoUri(), {
    dbName: process.env.MONGODB_DB || "qiskit_fall_fest",
  });
  console.log("MongoDB connected");
}

module.exports = connectDB;
module.exports.getMongoUri = getMongoUri;
