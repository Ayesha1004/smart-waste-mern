import mongoose from "mongoose";

const stopSchema = new mongoose.Schema(
  {
    sequence: { type: Number, required: true },
    tripNumber: { type: Number },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    city: { type: String, default: "" },
    reportId: { type: mongoose.Schema.Types.ObjectId, ref: "TrashReport", required: true },
  },
  { _id: false }
);

// Leaflet-compatible coordinate pairs: [latitude, longitude].
const tripSchema = new mongoose.Schema(
  {
    tripNumber: { type: Number, required: true },
    stopSequences: { type: [Number], default: undefined },
    geometry: { type: [[Number]], default: undefined },
    routingMode: { type: String, enum: ["road", "estimated"], required: true },
    fallbackReason: { type: String, default: "" },
    totalDistance: { type: Number, required: true }, // km
    estimatedDuration: { type: Number, required: true }, // minutes
  },
  { _id: false }
);

const depotSchema = new mongoose.Schema(
  {
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
  },
  { _id: false }
);

const routeSchema = new mongoose.Schema(
  {
    city: { type: String, required: true },
    wasteType: { type: String, default: "" }, // optional filter used when this route was built
    status: {
      type: String,
      enum: ["Pending", "InProgress", "Completed", "Archived"],
      default: "Pending",
    },
    totalDistance: { type: Number, default: 0 }, // km
    estimatedDuration: { type: Number, default: 0 }, // minutes
    stops: [stopSchema],
    // Optional for backward compatibility with routes created before road routing.
    depot: { type: depotSchema, default: undefined },
    trips: { type: [tripSchema], default: undefined },
    routingMode: { type: String, enum: ["road", "mixed", "estimated"], default: undefined },
  },
  {
    timestamps: { createdAt: "creationDate", updatedAt: "lastModified" },
  }
);

routeSchema.index({ status: 1 });
routeSchema.index({ city: 1 });
routeSchema.index({ "stops.reportId": 1 }); // used by the status-cascade lookup

export default mongoose.model("Route", routeSchema);
