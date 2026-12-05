require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const crypto = require("node:crypto");
const db = require("./db");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || "";
if (JWT_SECRET.length < 32) {
  throw new Error("Set JWT_SECRET to a random value of at least 32 characters.");
}
app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "20kb" }));
app.use(express.static(require("node:path").join(__dirname, "..", "public")));
app.use("/api/", rateLimit({ windowMs: 15 * 60 * 1000, limit: 120 }));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8 });
const signupSchema = z.object({
  mobile: z.string().regex(/^[6-9]\\d{9}$/, "Enter a valid 10-digit Indian mobile number"),
  password: z.string().min(8).max(72)
});
const rewardSchema = z.object({
  reason: z.enum(["quiz_correct", "memory_match", "daily_bonus"]),
  // Client does not submit a point amount; server owns reward values.
});

function tokenFor(user) {
  return jwt.sign({ sub: String(user.id), role: user.role }, JWT_SECRET, { expiresIn: "2h" });
}
function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  try {
    req.claims = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Please log in again." });
  }
}
function requireAdmin(req, res, next) {
  if (req.claims?.role !== "admin") return res.status(403).json({ error: "Admin access required." });
  next();
}
function publicUser(user) {
  return { id: user.id, mobile: user.mobile, role: user.role, points: user.points };
}

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "Smart Earning API" }));

app.post("/api/auth/signup", authLimiter, async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  try {
    const result = db.prepare(
      "INSERT INTO users(mobile,password_hash) VALUES(?,?)"
    ).run(parsed.data.mobile, passwordHash);
    const user = db.prepare("SELECT id,mobile,role,points FROM users WHERE id=?").get(result.lastInsertRowid);
    res.status(201).json({ user: publicUser(user), token: tokenFor(user) });
  } catch (e) {
    if (String(e.code).includes("SQLITE_CONSTRAINT")) return res.status(409).json({ error: "This mobile number is already registered." });
    throw e;
  }
});

app.post("/api/auth/login", authLimiter, async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid mobile number or password." });
  const user = db.prepare("SELECT * FROM users WHERE mobile=?").get(parsed.data.mobile);
  if (!user || !(await bcrypt.compare(parsed.data.password, user.password_hash))) {
    return res.status(401).json({ error: "Invalid mobile number or password." });
  }
  res.json({ user: publicUser(user), token: tokenFor(user) });
});

app.get("/api/me", requireAuth, (req, res) => {
  const user = db.prepare("SELECT id,mobile,role,points FROM users WHERE id=?").get(Number(req.claims.sub));
  if (!user) return res.status(404).json({ error: "Account not found." });
  res.json({ user });
});

const rewards = { quiz_correct: 10, memory_match: 5, daily_bonus: 10 };
app.post("/api/rewards/claim", requireAuth, (req, res) => {
  const parsed = rewardSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid reward type." });
  const userId = Number(req.claims.sub);
  const reason = parsed.data.reason;
  const amount = rewards[reason];
  const key = reason === "daily_bonus"
    ? `daily:${userId}:${new Date().toISOString().slice(0,10)}`
    : `${reason}:${userId}:${crypto.randomUUID()}`;

  const claim = db.transaction(() => {
    if (reason === "daily_bonus") {
      db.prepare("INSERT INTO daily_claims(user_id,claim_date) VALUES(?,?)")
        .run(userId, new Date().toISOString().slice(0,10));
    }
    db.prepare("INSERT INTO point_ledger(user_id,delta,reason,idempotency_key) VALUES(?,?,?,?)")
      .run(userId, amount, reason, key);
    db.prepare("UPDATE users SET points=points+? WHERE id=?").run(amount, userId);
    return db.prepare("SELECT points FROM users WHERE id=?").get(userId).points;
  });
  try {
    const points = claim();
    res.json({ awarded: amount, points, note: "Demo reward points only; not cash." });
  } catch (e) {
    if (String(e.code).includes("SQLITE_CONSTRAINT")) return res.status(409).json({ error: "Today's reward has already been claimed." });
    throw e;
  }
});

app.get("/api/wallet/history", requireAuth, (req, res) => {
  const rows = db.prepare(
    "SELECT delta,reason,created_at FROM point_ledger WHERE user_id=? ORDER BY id DESC LIMIT 50"
  ).all(Number(req.claims.sub));
  res.json({ transactions: rows });
});

// One-time admin bootstrap. Set a strong ADMIN_SETUP_KEY, call this endpoint once,
// then remove/disable the endpoint before production launch.
app.post("/api/admin/bootstrap", authLimiter, async (req, res) => {
  if (!process.env.ADMIN_SETUP_KEY || req.body.setupKey !== process.env.ADMIN_SETUP_KEY) {
    return res.status(403).json({ error: "Invalid setup key." });
  }
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const count = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role='admin'").get().n;
  if (count > 0) return res.status(409).json({ error: "Admin already bootstrapped. Disable this endpoint." });
  const hash = await bcrypt.hash(parsed.data.password, 12);
  const result = db.prepare("INSERT INTO users(mobile,password_hash,role) VALUES(?,?,'admin')")
    .run(parsed.data.mobile, hash);
  const user = db.prepare("SELECT id,mobile,role,points FROM users WHERE id=?").get(result.lastInsertRowid);
  res.status(201).json({ user: publicUser(user), token: tokenFor(user), warning: "Disable this bootstrap endpoint before public deployment." });
});

app.get("/api/admin/overview", requireAuth, requireAdmin, (_req, res) => {
  const users = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role='player'").get().n;
  const pointsIssued = db.prepare("SELECT COALESCE(SUM(delta),0) AS n FROM point_ledger").get().n;
  res.json({ users, pointsIssued, revenue: "Not connected — requires sponsor/ad contracts" });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Something went wrong." });
});
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(require("node:path").join(__dirname, "..", "public", "index.html"));
});
app.listen(PORT, () => console.log(`Smart Earning app + API listening on http://localhost:${PORT}`));
