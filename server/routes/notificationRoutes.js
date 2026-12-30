import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  createSocketTicket,
} from "../controllers/notificationController.js";

const router = express.Router();
router.use(protect);
router.get("/", getNotifications);
router.post("/socket-ticket", createSocketTicket);
router.patch("/read-all", markAllNotificationsRead);
router.patch("/:id/read", markNotificationRead);
export default router;
