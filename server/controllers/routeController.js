import Route from "../models/Route.js";
import TrashReport from "../models/TrashReport.js";
import { optimizeRoute } from "../services/routeOptimizer.js";

const DEPOT = { latitude: 25.027917, longitude: 67.026833 }; //jam chakro landfill
const DEPOT_CITY = "Karachi";


/**
 * GET /api/route?city=&status=&wasteType=&page=&pageSize=
 */
export async function getRoutes(req, res) {
  try {
    const { city, status, wasteType, page = 1, pageSize = 20 } = req.query;

    const filter = {};
    if (city) filter.city = { $regex: new RegExp(`^${city.trim()}$`, "i") };
    if (status) filter.status = status;
    if (wasteType) filter.wasteType = { $regex: new RegExp(`^${wasteType.trim()}$`, "i") };

    const skip = (Number(page) - 1) * Number(pageSize);

    const [routes, total] = await Promise.all([
      Route.find(filter).sort({ creationDate: -1 }).skip(skip).limit(Number(pageSize)),
      Route.countDocuments(filter),
    ]);

    return res.status(200).json({
      routes,
      total,
      page: Number(page),
      pageSize: Number(pageSize),
      totalPages: Math.ceil(total / Number(pageSize)),
    });
  } catch (err) {
    console.error("Get routes error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
}

/**
 * GET /api/route/:id
 */
export async function getRouteById(req, res) {
  try {
    const route = await Route.findById(req.params.id).populate("stops.reportId");
    if (!route) return res.status(404).json({ message: "Route not found" });
    return res.status(200).json({ route });
  } catch (err) {
    console.error("Get route error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
}

/**
 * POST /api/route/optimize
 * Body: { city, wasteType, vehicleCapacity }
 * Fetches all Pending reports matching the filters, runs the optimizer,
 * and saves the result as a new Route.
 */
export async function createOptimizedRoute(req, res) {
  try {
    const {
      city,
      wasteType,
      vehicleCapacity = 0,
    } = req.body;

    const capacity = Number(vehicleCapacity);

    if (!Number.isInteger(capacity) || capacity < 0) {
      return res.status(400).json({
        message: "Vehicle capacity must be a non-negative integer",
      });
    }

    // Find reports already assigned to active routes.
    const assignedReportIds = await Route.distinct(
      "stops.reportId",
      {
        status: {
          $in: ["Pending", "InProgress"],
        },
      }
    );

    // Only retrieve pending and unassigned reports.
    const reportFilter = {
      status: "Pending",
      _id: {
        $nin: assignedReportIds,
      },
    };

    if (city) {
      reportFilter.city = {
        $regex: new RegExp(`^${city.trim()}$`, "i"),
      };
    }

    if (wasteType) {
      // Match a detected/verified label; use the legacy primary field only
      // when the report has no multilabel array (an empty array is intentional).
      const escaped = wasteType.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const typePattern = new RegExp(`^${escaped}$`, "i");
      reportFilter.$or = [
        { "wasteTypes.label": typePattern },
        { wasteTypes: { $exists: false }, wasteType: typePattern },
        { wasteTypes: null, wasteType: typePattern },
      ];
    }

    const pendingReports = await TrashReport.find(reportFilter);

    if (pendingReports.length === 0) {
      return res.status(400).json({
        message: "No pending unassigned reports match these filters",
      });
    }

    const points = pendingReports.map((r) => ({
      latitude: r.latitude,
      longitude: r.longitude,
      city: r.city,
      reportId: r._id,
    }));

    const result = await optimizeRoute(
      points,
      DEPOT,
      DEPOT_CITY,
      capacity
    );

    // Routing calls are asynchronous; check again before saving in case
    // another administrator has assigned or updated these reports meanwhile.
    const candidateIds = result.stops.map(s => s.reportId);
    const [conflictingRoute, pendingCount] = await Promise.all([
      Route.exists({
        status: { $in: ["Pending", "InProgress"] },
        "stops.reportId": { $in: candidateIds },
      }),
      TrashReport.countDocuments({ _id: { $in: candidateIds }, status: "Pending" }),
    ]);
    if (conflictingRoute || pendingCount !== candidateIds.length) {
      return res.status(409).json({ message: "Reports changed during optimization. Please generate the route again." });
    }

    const route = await Route.create({
      city: city || "Multiple",
      wasteType: wasteType || "",
      status: "Pending",

      totalDistance: result.totalDistance,
      estimatedDuration: result.estimatedTime,
      depot: result.depot,
      trips: result.trips,
      routingMode: result.routingMode,

      stops: result.stops.map((s, i) => ({
        sequence: i + 1,
        tripNumber: s.tripNumber,
        latitude: s.latitude,
        longitude: s.longitude,
        city: s.city,
        reportId: s.reportId,
      })),
    });

    return res.status(201).json({ route });

  } catch (err) {
    console.error("Create optimized route error:", err);

    return res.status(500).json({
      message: "Failed to optimize route",
      error: err.message,
    });
  }
}

const VALID_TRANSITIONS = {
  Pending: ["InProgress", "Completed", "Archived"],
  InProgress: ["Completed", "Pending"],
  Completed: ["Pending", "InProgress", "Archived"],
  Archived: ["Pending"],
};

/**
 * PUT /api/route/:id/status
 */
export async function updateRouteStatus(req, res) {
  try {
    const { status } = req.body;

    const route = await Route.findById(req.params.id);

    if (!route) {
      return res.status(404).json({
        message: "Route not found",
      });
    }

    // Validate the requested status transition.
    if (!VALID_TRANSITIONS[route.status]?.includes(status)) {
      return res.status(400).json({
        message: `Invalid status transition from ${route.status} to ${status}`,
      });
    }

    // Retrieve all report IDs associated with the route.
    const reportIds = route.stops.map(
      (stop) => stop.reportId
    );

    // Check for conflicting active routes before reactivation.
    if (status === "Pending" || status === "InProgress") {
      const conflictingRoute = await Route.exists({
        _id: { $ne: route._id },
        status: { $in: ["Pending", "InProgress"] },
        "stops.reportId": { $in: reportIds },
      });

      if (conflictingRoute) {
        return res.status(409).json({
          message: "Some reports are already assigned to another active route",
        });
      }
    }

    // Starting a route:
    // Move pending reports into InProgress.
    if (status === "InProgress") {
      await TrashReport.updateMany(
        {
          _id: { $in: reportIds },
          status: "Pending",
        },
        {
          $set: { status: "InProgress" },
        }
      );
    }

    // Completing a route:
    // Complete every report associated with it.
    else if (status === "Completed") {
      await TrashReport.updateMany(
        {
          _id: { $in: reportIds },
        },
        {
          $set: { status: "Completed" },
        }
      );
    }

    // Resetting or reopening a route:
    // Return all associated reports to Pending.
    else if (status === "Pending") {
      await TrashReport.updateMany(
        {
          _id: { $in: reportIds },
        },
        {
          $set: { status: "Pending" },
        }
      );
    }

    // Archived routes preserve existing report statuses.

    route.status = status;
    await route.save();

    return res.status(200).json({
      message: "Route status updated successfully",
      route,
    });

  } catch (err) {
    console.error("Update route status error:", err);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
}

/**
 * GET /api/route/stats
 */
export async function getRouteStats(req, res) {
  try {
    const [total, byStatus] = await Promise.all([
      Route.countDocuments(),
      Route.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    ]);

    const statusCounts = { Pending: 0, InProgress: 0, Completed: 0, Archived: 0 };
    byStatus.forEach((s) => {
      statusCounts[s._id] = s.count;
    });

    return res.status(200).json({ total, byStatus: statusCounts });
  } catch (err) {
    console.error("Get route stats error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
}
