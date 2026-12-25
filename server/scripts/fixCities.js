/**
 * One-off data fix: normalizes city names on trash reports so the
 * Manage Routes city filter (which matches exactly) finds them.
 *
 * Older reports were geocoded without an English-language hint and stored
 * names like "کراچی ڈویژن" or "ضلع لاہور". This renames them and, optionally,
 * removes reports that fall outside Pakistan (e.g. emulator default GPS).
 *
 * Run from server/:
 *   node scripts/fixCities.js            (rename only)
 *   node scripts/fixCities.js --prune    (also archive routes holding, then
 *                                         delete, reports outside Pakistan)
 */
import mongoose from "mongoose";
import dotenv from "dotenv";
import dns from "dns";

import TrashReport from "../models/TrashReport.js";
import Route from "../models/Route.js";

dotenv.config();
dns.setServers(["1.1.1.1", "8.8.8.8"]);

const RENAMES = [
  { match: /کراچی/, to: "Karachi" },
  { match: /لاہور/, to: "Lahore" },
  { match: /اسلام آباد/, to: "Islamabad" },
];

// Rough bounding box of Pakistan.
const PK = { minLat: 23.5, maxLat: 37.2, minLng: 60.8, maxLng: 77.9 };

async function run() {
  const prune = process.argv.includes("--prune");
  await mongoose.connect(process.env.MONGO_URI);

  for (const { match, to } of RENAMES) {
    const res = await TrashReport.updateMany(
      { city: { $regex: match, $ne: to } },
      { $set: { city: to } }
    );
    console.log(`Renamed ${res.modifiedCount} report(s) to ${to}`);
  }

  const outside = await TrashReport.find({
    $or: [
      { latitude: { $lt: PK.minLat } },
      { latitude: { $gt: PK.maxLat } },
      { longitude: { $lt: PK.minLng } },
      { longitude: { $gt: PK.maxLng } },
    ],
  });
  console.log(`${outside.length} report(s) outside Pakistan`);

  if (prune && outside.length) {
    const ids = outside.map((r) => r._id);
    const archived = await Route.updateMany(
      { "stops.reportId": { $in: ids }, status: "Pending" },
      { $set: { status: "Archived" } }
    );
    const active = await Route.countDocuments({
      "stops.reportId": { $in: ids },
      status: "InProgress",
    });
    if (active) {
      console.log(`Skipped delete: ${active} InProgress route(s) still use them`);
    } else {
      const del = await TrashReport.deleteMany({ _id: { $in: ids } });
      console.log(`Archived ${archived.modifiedCount} route(s), deleted ${del.deletedCount} report(s)`);
    }
  }

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("fixCities failed:", err);
  process.exit(1);
});
