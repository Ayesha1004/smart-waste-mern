import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { connectDB } from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import trashReportRoutes from "./routes/trashReportRoutes.js";
import path from "path";
import { fileURLToPath } from "url";
import dns from 'dns';

dns.setServers(["1.1.1.1", "8.8.8.8"]);

import routeRoutes from "./routes/routeRoutes.js";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load server/.env regardless of the directory the process is started from
dotenv.config({ path: path.join(__dirname, ".env") });
connectDB();

const app = express();

app.use(
  cors({
    // Comma-separated list; the Android (Capacitor) app is served from http://localhost
    origin: (process.env.CLIENT_ORIGIN || "http://localhost:5173,http://localhost").split(","),
    credentials: true,
  })
);
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/user", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/trashreport", trashReportRoutes);
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use("/api/route", routeRoutes);

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

// Fallback error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: "Something went wrong" });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
