import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import { uploadImage } from "../middleware/uploadMiddleware.js";

import {
  extractCoordinates,
  uploadReport,
  getMyReports,
  getReportById,
  deleteReport,
} from "../controllers/trashReportController.js";

const router = express.Router();

// All routes require a logged-in user.
router.use(protect);

router.post(
  "/extract-coordinates",
  uploadImage.single("image"),
  extractCoordinates
);

router.post(
  "/upload",
  uploadImage.single("image"),
  uploadReport
);

router.get("/mine", getMyReports);
router.get("/:id", getReportById);
router.delete("/:id", deleteReport);

export default router;