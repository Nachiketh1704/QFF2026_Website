const crypto = require("crypto");
const { promisify } = require("util");
const scrypt = promisify(crypto.scrypt);
const KEYLEN = 64;

// --- Passwords (built-in scrypt; stored as "scrypt:<saltHex>:<hashHex>") ---
async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = await scrypt(password, salt, KEYLEN);
  return `scrypt:${salt}:${hash.toString("hex")}`;
}

async function verifyPassword(password, stored) {
  if (!stored || typeof stored !== "string") return false;
  const [scheme, salt, hashHex] = stored.split(":");
  if (scheme !== "scrypt" || !salt || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(password, salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

// --- Tokens: HS256 JWT-style, signed with AUTH_SECRET (falls back to ADMIN_KEY) ---
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

function tokenSecret() {
  return process.env.AUTH_SECRET || process.env.JWT_SECRET || process.env.ADMIN_KEY || "";
}

const b64url = (input) =>
  Buffer.from(input).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function signToken(payload) {
  const secret = tokenSecret();
  if (!secret) throw new Error("AUTH_SECRET (or ADMIN_KEY) is not configured on the server.");
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const body = b64url(JSON.stringify({ ...payload, iat: now, exp: now + TOKEN_TTL_SECONDS }));
  const sig = b64url(crypto.createHmac("sha256", secret).update(`${header}.${body}`).digest());
  return `${header}.${body}.${sig}`;
}

function verifyToken(token) {
  const secret = tokenSecret();
  if (!secret || !token) return null;
  const parts = String(token).split(".");
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = b64url(crypto.createHmac("sha256", secret).update(`${header}.${body}`).digest());
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64").toString("utf8"));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch (_) {
    return null;
  }
}

const User = require("./models/User");

// Express middleware: requires a valid Bearer token, attaches req.user.
// Loads the user fresh from the DB so team links made after login (e.g.
// registering a team while logged in) apply without re-logging in.
async function requireAuth(req, res, next) {
  const header = req.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  const payload = verifyToken(token);
  if (!payload) return res.status(401).json({ error: "Please log in to continue." });
  try {
    const user = await User.findOne({ userId: payload.sub }).lean();
    if (!user) return res.status(401).json({ error: "Account not found. Please log in again." });
    req.user = { sub: user.userId, email: user.email, name: user.name, phone: user.phone || null, role: user.role, teamId: user.teamId || null };
    next();
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}

module.exports = { hashPassword, verifyPassword, signToken, verifyToken, requireAuth };
