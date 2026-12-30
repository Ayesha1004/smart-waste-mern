import express from "express";
import { createServer } from "node:http";
import notificationRoutes from "./routes/notificationRoutes.js";
import { initNotificationSocket } from "./services/notificationSocket.js";
import cors from "cors";
import dotenv from "dotenv";
import morgan from "morgan"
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
const httpServer = createServer(app);
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost",
  "https://localhost"
];
initNotificationSocket(httpServer, allowedOrigins);
app.use(morgan("dev"));

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/user", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/trashreport", trashReportRoutes);
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use("/api/route", routeRoutes);
app.use("/api/notifications", notificationRoutes);

app.get("/api/health", (req, res) => res.json({ status: "ok" }));

// Fallback error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: "Something went wrong" });
});

const PORT = process.env.PORT || 5000;
httpServer.listen(PORT, () => console.log(`Server running on port ${PORT}`));
