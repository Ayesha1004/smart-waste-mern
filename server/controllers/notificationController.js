import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import { issueSocketTicket, notifyUser } from "../services/notificationSocket.js";

export async function getNotifications(req, res) {
  try {
    const userId = req.user._id;
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ userId }).sort({ createdAt: -1, _id: -1 }).limit(50).lean(),
      Notification.countDocuments({ userId, readAt: null }),
    ]);
    return res.json({ notifications, unreadCount });
  } catch (err) {
    console.error("Get notifications:", err.message);
    return res.status(500).json({ message: "Could not load notifications" });
  }
}

export async function markNotificationRead(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid notification ID" });
    }
    const userId = req.user._id;
    // Never allow a resident to modify another person's notification.
    const updated = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId, readAt: null },
      { $set: { readAt: new Date() } },
      { new: true }
    );
    if (!updated) {
      const exists = await Notification.exists({ _id: req.params.id, userId });
      if (!exists) return res.status(404).json({ message: "Notification not found" });
    }
    if (updated) notifyUser(userId);
    return res.json({ message: "Notification read" });
  } catch (err) {
    console.error("Mark notification:", err.message);
    return res.status(500).json({ message: "Could not update notification" });
  }
}

export async function markAllNotificationsRead(req, res) {
  try {
    const userId = req.user._id;
    const result = await Notification.updateMany({ userId, readAt: null }, { $set: { readAt: new Date() } });
    if (result.modifiedCount) notifyUser(userId);
    return res.json({ message: "All notifications read" });
  } catch (err) {
    console.error("Mark notifications:", err.message);
    return res.status(500).json({ message: "Could not update notifications" });
  }
}

export function createSocketTicket(req, res) {
  try {
    return res.json({ ticket: issueSocketTicket(req.user._id) });
  } catch (err) {
    return res.status(503).json({ message: "Notification connection unavailable" });
  }
}
