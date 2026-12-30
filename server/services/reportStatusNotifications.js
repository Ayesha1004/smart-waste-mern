import mongoose from "mongoose";
import TrashReport from "../models/TrashReport.js";
import Notification from "../models/Notification.js";
import { notifyUser } from "./notificationSocket.js";

const CONTENT = {
  InProgress: {
    title: "Collection in progress",
    message: "Your waste report is now in progress. Open My reports to view its status.",
  },
  Completed: {
    title: "Waste report completed",
    message: "Your waste report has been marked as completed.",
  },
  Pending: {
    title: "Report returned to pending",
    message: "Your waste report has been returned to pending and is awaiting collection.",
  },
};

// Run within the caller's transaction. A status update and its notification
// are committed together. No notification for an unchanged status.
export async function changeReportStatuses(filter, status, session) {
  if (!CONTENT[status]) throw new Error("Invalid report notification status");
  const reports = await TrashReport.find({
    $and: [filter, { status: { $ne: status } }],
  }).select("_id userId status").session(session).lean();
  if (!reports.length) return [];
  const ids = reports.map(report => report._id);
  await TrashReport.updateMany({ _id: { $in: ids } }, { $set: { status } }, { session });
  const notifications = reports.map(report => ({
    userId: report.userId,
    reportId: report._id,
    status,
    ...CONTENT[status],
  }));
  await Notification.insertMany(notifications, { session });
  return notifications;
}

// Transactions require a replica set (MongoDB Atlas supports this).
// Emit only after commit; failed/aborted writes never generate a live event.
export async function runStatusTransaction(work) {
  await Notification.init();
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    for (const userId of new Set((result?.notifications || []).map(n => String(n.userId)))) {
      notifyUser(userId);
    }
    return result;
  } finally {
    await session.endSession();
  }
}
