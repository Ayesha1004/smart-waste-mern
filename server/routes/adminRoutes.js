import express from "express";
import { protect, authorize } from "../middleware/authMiddleware.js";

import {
  adminGetAllUsers,
  adminGetUserById,
  adminUpdateUser,
  adminDeleteUser,
} from "../controllers/userController.js";

import {
  adminGetAllReports,
  adminCorrectReportLabel,
  adminDeleteReport,
  adminUpdateReportStatus,
} from "../controllers/trashReportController.js";

import { getDashboardStats } from "../controllers/dashboardController.js";

const router = express.Router();

// All routes require authentication and admin privileges.
router.use(protect, authorize("admin"));

router.get("/users", adminGetAllUsers);
router.get("/dashboard-stats", getDashboardStats);
router.get("/users/:id", adminGetUserById);
router.get("/reports", adminGetAllReports);

router.put("/reports/:id/correct", adminCorrectReportLabel);

// Admin report status management
router.put("/reports/:id/status", adminUpdateReportStatus);

router.put("/users/:id", adminUpdateUser);
router.delete("/reports/:id", adminDeleteReport);
router.delete("/users/:id", adminDeleteUser);

export default router;