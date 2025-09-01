import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "fs";
import path from "path";
import sqlite3 from "sqlite3";
import { open } from "sqlite";
import bodyParser from "body-parser";

const app = express();
const PORT = process.env.PORT || 5174;

app.use(cors());
app.use(bodyParser.json({ limit: "10mb" }));
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

// ensure uploads folder
if (!fs.existsSync("uploads")) fs.mkdirSync("uploads");

// sqlite DB
const dbFile = path.join(process.cwd(), "db.sqlite");
let db; // <-- let kullan

// Top-level async IIFE ile aç
(async () => {
  db = await open({
    filename: dbFile,
    driver: sqlite3.Database
  });

  console.log("Connected to SQLite database");

})();


console.log("Connected to SQLite database");

(async () => {
  db = await open({ filename: dbFile, driver: sqlite3.Database });
  await db.exec(`PRAGMA foreign_keys = ON;`);

  await db.exec(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT,
    role TEXT
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS technicians (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS faults (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT,
    description TEXT,
    photoUrl TEXT,
    status TEXT DEFAULT 'open',
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );`);

  await db.exec(`CREATE TABLE IF NOT EXISTS updates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    faultId INTEGER,
    message TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(faultId) REFERENCES faults(id) ON DELETE CASCADE
  );`);

  // default admin user
  const admin = await db.get("SELECT * FROM users WHERE username = ?", "admin");
  if (!admin) {
    await db.run("INSERT INTO users (username, password, role) VALUES (?, ?, ?)", ["admin", "admin", "admin"]);
  }
})().catch(e => { console.error(e); process.exit(1); });

// multer for uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads"),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, Date.now().toString(36) + "-" + Math.random().toString(36).slice(2,8) + ext);
  }
});
const upload = multer({ storage });

// --- Auth (simple) ---
// returns { success, role, username } or 401
app.post("/api/login", async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ message: "username/password required" });

  // Check users table
  let user = await db.get(
    "SELECT * FROM users WHERE username = ? AND password = ?",
    username,
    password
  );

  // check technician table
  if (!user) {
    user = await db.get(
      "SELECT *, 'technician' as role FROM technicians WHERE username = ? AND password = ?",
      username,
      password
    );
  }

  if (!user) return res.status(401).json({ message: "Invalid credentials" });

  res.json({ username: user.username, role: user.role });
});


// --- Admin endpoints: manage technicians ---
app.get("/api/technicians", async (req, res) => {
  const rows = await db.all("SELECT id, username FROM technicians ORDER BY id DESC");
  res.json(rows);
});

app.post("/api/technicians", async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ message: "username/password required" });
  try {
    const info = await db.run("INSERT INTO technicians (username, password) VALUES (?, ?)", username, password);
    res.status(201).json({ id: info.lastID, username });
  } catch (e) {
    res.status(409).json({ message: "User exists or error" });
  }
});

app.delete("/api/technicians/:id", async (req, res) => {
  const id = req.params.id;
  const info = await db.run("DELETE FROM technicians WHERE id = ?", id);
  res.json({ success: info.changes > 0 });
});

// --- Faults ---
// list faults (optionally ?status=open|resolved)
app.get("/api/faults", async (req, res) => {
  const status = req.query.status;
  let rows;
  if (status === "open") rows = await db.all("SELECT * FROM faults WHERE status = 'open' ORDER BY createdAt DESC");
  else if (status === "resolved") rows = await db.all("SELECT * FROM faults WHERE status = 'resolved' ORDER BY createdAt DESC");
  else rows = await db.all("SELECT * FROM faults ORDER BY createdAt DESC");
  res.json(rows);
});

// create fault (accepts photoUrl or upload via /api/upload)
app.post("/api/faults", async (req, res) => {
  const { title, description, photoUrl } = req.body;
  if (!title) return res.status(400).json({ message: "title required" });
  const info = await db.run("INSERT INTO faults (title, description, photoUrl, status) VALUES (?, ?, ?, 'open')", title, description || "", photoUrl || null);
  const row = await db.get("SELECT * FROM faults WHERE id = ?", info.lastID);
  res.status(201).json(row);
});

// upload endpoint
app.post("/api/upload", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ message: "file required" });
  const url = `/uploads/${req.file.filename}`;
  res.json({ url });
});

// add update to fault
app.post("/api/faults/:id/updates", async (req, res) => {
  const id = req.params.id;
  const { message } = req.body;
  if (!message) return res.status(400).json({ message: "message required" });
  const info = await db.run("INSERT INTO updates (faultId, message) VALUES (?, ?)", id, message);
  const row = await db.get("SELECT * FROM updates WHERE id = ?", info.lastID);
  res.status(201).json(row);
});

// list updates for a fault
app.get("/api/faults/:id/updates", async (req, res) => {
  const id = req.params.id;
  const rows = await db.all("SELECT * FROM updates WHERE faultId = ? ORDER BY createdAt DESC", id);
  res.json(rows);
});

// mark resolved
app.post("/api/faults/:id/resolve", async (req, res) => {
  const id = req.params.id;
  const info = await db.run("UPDATE faults SET status = 'resolved' WHERE id = ?", id);
  res.json({ success: info.changes > 0 });
});

app.listen(PORT, () => console.log(`Backend listening on http://localhost:${PORT}`));
