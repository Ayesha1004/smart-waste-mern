import User from "../models/User.js";
import TrashReport from "../models/TrashReport.js";
import Route from "../models/Route.js";
import { buildRecentActivity } from "../utils/dashboardActivity.js";

const REPORT_STATUSES = ["Pending", "InProgress", "Completed"];
const ROUTE_STATUSES = ["Pending", "InProgress", "Completed", "Archived"];
const ACTIVITY_LIMIT = 10;

async function countByStatus(Model, statuses) {
  const rows = await Model.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]);
  const counts = Object.fromEntries(statuses.map((s) => [s, 0]));
  rows.forEach((row) => {
    if (row._id in counts) counts[row._id] = row.count;
  });
  return counts;
}

export async function getDashboardStats(req, res) {
  try {
    const [
      totalUsers,
      totalReports,
      totalRoutes,
      reportsByStatus,
      routesByStatus,
      latestReports,
      latestRoutes,
    ] = await Promise.all([
      User.countDocuments(),
      TrashReport.countDocuments(),
      Route.countDocuments(),
      countByStatus(TrashReport, REPORT_STATUSES),
      countByStatus(Route, ROUTE_STATUSES),
      TrashReport.find()
        .sort({ lastModified: -1 })
        .limit(ACTIVITY_LIMIT)
        .populate("userId", "fullName")
        .lean(),
      Route.find().sort({ lastModified: -1 }).limit(ACTIVITY_LIMIT).lean(),
    ]);

    return res.status(200).json({
      users: { total: totalUsers },
      reports: { total: totalReports, byStatus: reportsByStatus },
      routes: { total: totalRoutes, byStatus: routesByStatus },
      recentActivity: buildRecentActivity(latestReports, latestRoutes, ACTIVITY_LIMIT),
    });
  } catch (err) {
    console.error("Dashboard stats error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
}