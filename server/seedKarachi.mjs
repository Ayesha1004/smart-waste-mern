// SWMS Karachi QA seeder — place in server/ alongside models/ and services/.
// By default preview only: no database connection, model inference or writes.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import dns from "node:dns";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PHOTO_DIR = path.join(ROOT, "qa-karachi-images");
const UPLOADS = path.join(ROOT, "uploads");
const CLASSES = ["cardboard", "glass", "metal", "paper", "plastic", "trash"];
const PREFIX = "smartwaste_qa_karachi";
const args = process.argv.slice(2);
const flags = ["--apply", "--check-schema", "--infer-only", "--local-only"];
for (const arg of args) {
  if (!flags.includes(arg) && !/^--(?:users|reports)=\d+$/.test(arg)) {
    throw new Error(`Unknown argument: ${arg}. See README.`);
  }
}
const modes = ["--apply", "--check-schema", "--infer-only"].filter(x => args.includes(x));
if (modes.length > 1) throw new Error("Choose at most one mode.");
const mode = modes[0] || "preview";
function numberArg(key, fallback) {
  const values = args.filter(arg => arg.startsWith(`--${key}=`));
  if (values.length > 1) throw new Error(`Repeated --${key}`);
  return values.length ? Number(values[0].split("=")[1]) : fallback;
}
const usersCount = numberArg("users", 250);
const reportsCount = numberArg("reports", 500);
if (!Number.isInteger(usersCount) || usersCount < 200 || usersCount > 300) {
  throw new Error("--users must be between 200 and 300.");
}
if (!Number.isInteger(reportsCount) || reportsCount < usersCount || reportsCount > 1200) {
  throw new Error("--reports must be at least the resident count and at most 1200.");
}
const localOnly = args.includes("--local-only");

// Approximate neighbourhood centres. These are synthetic test locations,
// not exact home addresses or photo capture coordinates. No geocoder calls.
const AREAS = [
  ["Gulshan-e-Iqbal",24.919,67.096],
  ["Gulistan-e-Johar",24.918,67.130],
  ["North Nazimabad",24.939,67.040],
  ["Nazimabad",24.916,67.033],
  ["PECHS",24.869,67.063],
  ["Clifton",24.824,67.038],
  ["DHA",24.802,67.066],
  ["Saddar",24.858,67.028],
  ["Bahadurabad",24.880,67.069],
  ["Federal B Area",24.927,67.068],
  ["Liaquatabad",24.911,67.051],
  ["Korangi",24.832,67.133],
  ["Landhi",24.853,67.202],
  ["Malir",24.886,67.197],
  ["Model Colony",24.899,67.186],
  ["North Karachi",24.984,67.060],
  ["Scheme 33",24.949,67.156],
  ["Shah Faisal Colony",24.880,67.142],
  ["Lyari",24.873,66.997],
  ["SITE Area",24.908,66.996],
];
const FIRST = ["Ayesha","Bilal","Sara","Usman","Hira","Hamza","Zainab","Ahmed","Mariam","Saad","Fatima","Omer","Noor","Ali","Sana","Hassan","Iqra","Danish","Amna","Zoya","Talha","Hammad","Mahnoor","Sufyan","Rida"];
const LAST = ["Khan","Ahmed","Malik","Tariq","Siddiqui","Raza","Sheikh","Farooq","Hussain","Qureshi","Ansari","Mirza"];
const hash = text => createHash("sha256").update(text).digest("hex");
const idFor = i => hash(`swms-karachi-v1:${usersCount}:${reportsCount}:${localOnly}:${i}`).slice(0,24);
const email = i => i === 0 ? "admin@smartwaste-qa.test" : `resident${i}@smartwaste-qa.test`;
const choices = JSON.parse(await fs.readFile(path.join(PHOTO_DIR,"sources.json"),"utf8"));
const knownFiles = new Set();
for (const entry of choices) {
  if (!/^[\w-]+\.jpg$/i.test(entry.file) || knownFiles.has(entry.file)) {
    throw new Error("Invalid or duplicate photo entry");
  }
  knownFiles.add(entry.file);
}
const localPhotos = choices.filter(x => x.split === "user_shared_local");
const otherPhotos = choices.filter(x => x.split !== "user_shared_local");
const images = (localOnly ? localPhotos : Array.from(
  { length: Math.max(localPhotos.length, otherPhotos.length) },
  (_,i) => [localPhotos[i],otherPhotos[i]]
).flat().filter(Boolean));
// A local-only mode remains available when using only user-provided photos.
if (!images.length) throw new Error("No eligible images found.");
for (const x of images) await fs.access(path.join(PHOTO_DIR,x.file));

const residents = Array.from({ length: usersCount }, (_,i) => {
  const area = AREAS[i % AREAS.length][0];
  return {
    index: i+1,
    fullName: `${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length) % LAST.length]}`,
    email: email(i+1),
    role: "user",
    address: `Demo Unit ${String(i+1).padStart(3,"0")}, ${area}, Karachi`,
    city: "Karachi",
    state: "Sindh",
    postalCode: "",
    area,
  };
});
const admin = {
  index: 0, fullName: "SWMS QA Administrator", email: email(0),
  role: "admin", address: "Demo municipal office, Karachi",
  city: "Karachi", state: "Sindh", postalCode: ""
};

function coord(i, axis) {
  const unit = parseInt(hash(`coord:${i}:${axis}`).slice(0,8),16) / 0xffffffff;
  return (unit - 0.5) * 0.005; // up to ~250–280 m either side of area centre
}
const plan = Array.from({length:reportsCount},(_,i) => {
  const owner = residents[i % usersCount];
  const [,lat,lng] = AREAS[(owner.index-1)%AREAS.length];
  const slot = (i + Math.floor(i / usersCount) * 3) % 10;
  const status = slot < 6 ? "Pending" : slot < 8 ? "InProgress" : "Completed";
  const photo = images[i % images.length];
  return {
    id: idFor(i),
    owner, photo,
    latitude: Number((lat + coord(i,"lat")).toFixed(6)),
    longitude: Number((lng + coord(i,"lng")).toFixed(6)),
    status,
    description: `[FYP QA FIXTURE - NOT TRAINING DATA] Demo report ${String(i+1).padStart(3,"0")} near ${owner.area}, Karachi.`,
  };
});
const counts = (items,key) => items.reduce((out,x) => {
  const k=key(x); out[k]=(out[k]||0)+1; return out;
},{});
const used = [...new Set(plan.map(x=>x.photo.file))];
console.log(`Residents: ${residents.length}; admins: 1; reports: ${plan.length}; unique photos: ${used.length}; location: Karachi only.`);
console.table(counts(residents,x=>x.area));
console.table(counts(plan,x=>x.status));
console.table(plan.slice(0,8).map(x=>({
  resident:x.owner.email,area:x.owner.area,photo:x.photo.file,
  latitude:x.latitude,longitude:x.longitude,status:x.status
})));
if (mode === "preview") {
  console.log("Preview only. No AI inference or DB writes. Use --infer-only, --check-schema or --apply.");
  process.exit(0);
}

// Load dotenv before the actual classifier module, just as app config expects.
// The existing service controls model selection, preprocessing and thresholds.
const {default:dotenv} = await import("dotenv");
dotenv.config({path:path.join(ROOT,".env")});
dns.setServers(["1.1.1.1","8.8.8.8"]);
const {classifyWaste} = await import("./services/aiClassifierService.js");
if (typeof classifyWaste !== "function") throw new Error("Missing classifyWaste export.");

function requireScore(value,field) {
  if (typeof value !== "number" || !Number.isFinite(value) || value<0 || value>1) {
    throw new Error(`Invalid classifier ${field}: ${String(value)}`);
  }
  return value;
}
function prediction(result) {
  if (!result || !CLASSES.includes(result.wasteType)) throw new Error("Invalid classifier primary label.");
  if (!Array.isArray(result.wasteTypes)) throw new Error("Your classifier is not returning wasteTypes. Activate the multi-label aiClassifierService.js before seeding.");
  if (typeof result.needsReview !== "boolean") throw new Error("Classifier needsReview must be boolean.");
  const seen = new Set();
  const wasteTypes = result.wasteTypes.map(item => {
    if (!CLASSES.includes(item.label) || seen.has(item.label)) throw new Error("Invalid or duplicate multi-label class.");
    seen.add(item.label);
    return {label:item.label,confidence:requireScore(item.confidence,"label confidence")};
  });
  return {
    wasteType:result.wasteType,
    aiConfidence:requireScore(result.confidence,"confidence"),
    wasteTypes,
    needsReview:result.needsReview,
  };
}

const predictions = new Map();
async function inferPhotos() {
  for (const file of used) {
    const buffer = await fs.readFile(path.join(PHOTO_DIR,file));
    // One real inference per unique image, reused for identical fixture copies.
    // No label CSV, no mock scores, no inference threshold modifications.
    const result = prediction(await classifyWaste(buffer));
    predictions.set(file,result);
    console.log(`AI [${predictions.size}/${used.length}] ${file}: ${result.wasteTypes.map(x=>x.label+"="+x.confidence.toFixed(3)).join(", ") || "(no accepted labels)"}; primary=${result.wasteType}; review=${result.needsReview}`);
  }
  console.log("Actual classifier output on",predictions.size,"unique photos.");
  console.table(counts(plan,x=>predictions.get(x.photo.file).wasteType));
}
if (mode === "--infer-only") { await inferPhotos(); process.exit(0); }

const {default:mongoose} = await import("mongoose");
const User = (await import("./models/User.js")).default;
const TrashReport = (await import("./models/TrashReport.js")).default;

for (const field of ["fullName","email","passwordHash","role","address","city","state","postalCode"]) {
  if (!User.schema.path(field)) throw new Error("User schema missing: "+field);
}
if (typeof User.schema.methods.comparePassword !== "function") throw new Error("Missing User.comparePassword.");
const userRoles = User.schema.path("role").enumValues;
if (!["user","admin"].every(x=>userRoles.includes(x))) throw new Error("Unexpected User role enum.");
for (const field of ["userId","imageUrl","description","wasteType","wasteTypes","aiConfidence","needsReview","latitude","longitude","city","hasGpsData","wasLabelCorrected","status"]) {
  if (!TrashReport.schema.path(field)) throw new Error("TrashReport schema missing: "+field);
}
function accountFields({index,area,...fields},password) {
  return {...fields,passwordHash:password};
}
function reportFields(x,userId,dbName) {
  const filename = `fypqa-${dbName}-${x.id}.jpg`;
  return {
    filename,
    data: {
      _id:new mongoose.Types.ObjectId(x.id),
      userId, imageUrl:`/uploads/${filename}`, description:x.description,
      ...predictions.get(x.photo.file),
      latitude:x.latitude, longitude:x.longitude, city:"Karachi",
      hasGpsData:false, wasLabelCorrected:false, status:x.status,
    },
  };
}
const accounts = [admin,...residents];
const appUri = process.env.MONGO_URI || process.env.MONGODB_URI;
const uri = process.env.SEED_MONGO_URI || appUri;
let dbName = PREFIX;
let password = "SchemaCheckOnly-123!";
if (mode === "--apply") {
  if (!uri || (process.env.SEED_MONGO_URI && appUri && uri!==appUri)) {
    throw new Error("Set app MONGO_URI to the dedicated Karachi QA database.");
  }
  dbName = decodeURIComponent(new URL(uri).pathname.replace(/^\//,""));
  const expectedDbName = process.env.SEED_TARGET_DB || PREFIX;

if (
  dbName !== expectedDbName ||
  !/^[a-zA-Z0-9_-]+$/.test(dbName)
) {
  throw new Error(
    `Database mismatch. Expected ${expectedDbName}, received ${dbName}`
  );
}
  password = process.env.SEED_PASSWORD;
  if (!password || password.length<12 || Buffer.byteLength(password,"utf8")>72) {
    throw new Error("Set a private test-only SEED_PASSWORD (minimum 12 characters; max 72 UTF-8 bytes) in server/.env.");
  }
}
await inferPhotos(); // abort on ANY bad image / classifier failure before DB writes
for (const account of accounts) await new User(accountFields(account,password)).validate();
for (const x of plan) await new TrashReport(reportFields(x,new mongoose.Types.ObjectId(),dbName).data).validate();
if (mode === "--check-schema") {
  console.log("Actual-inference schema check passed. No DB connection or writes.");
  process.exit(0);
}

try {
  await mongoose.connect(uri,{serverSelectionTimeoutMS:10000});
  if (mongoose.connection.name!==dbName) throw new Error("Connected DB mismatch.");
  const emails = accounts.map(x=>x.email);
  const ids = plan.map(x=>new mongoose.Types.ObjectId(x.id));
  // Dedicated QA DB only. Never delete/drop accounts, reports or routes.
  const existing = new Map((await User.find({email:{$in:emails}})).map(x=>[x.email,x]));
  for (const account of accounts) {
    const u=existing.get(account.email);
    if (u && (u.role!==account.role || !(await u.comparePassword(password)))) {
      throw new Error("Existing QA account has another password or role: "+account.email+". Use original test password or fresh suffix.");
    }
  }
  const usersByEmail = new Map();
  for (const account of accounts) {
    const old = existing.get(account.email);
    const u = old || await User.create(accountFields(account,password)); // pre-save bcrypt hook
    if (!old && !(await u.comparePassword(password))) throw new Error("Password hash verification failed.");
    usersByEmail.set(account.email,u);
    if (usersByEmail.size%25===0 || usersByEmail.size===accounts.length) console.log(`Accounts ready: ${usersByEmail.size}/${accounts.length}`);
  }
  const oldReports = new Map((await TrashReport.find({_id:{$in:ids}}).select("_id userId imageUrl").lean()).map(r=>[String(r._id),r]));
  const docs = plan.map(x=>({x,...reportFields(x,usersByEmail.get(x.owner.email)._id,dbName)}));
  for (const {x,data} of docs) {
    const old=oldReports.get(x.id);
    if (old && (String(old.userId)!==String(data.userId) || old.imageUrl!==data.imageUrl)) {
      throw new Error("Existing fixture owner/image mismatch: "+x.id);
    }
  }
  await fs.mkdir(UPLOADS,{recursive:true});
  for (let i=0;i<docs.length;i++) {
    const {x,filename,data}=docs[i];
    // Independent copy per report, so deleting one report can't remove another's image.
    await fs.copyFile(path.join(PHOTO_DIR,x.photo.file),path.join(UPLOADS,filename));
    if (!oldReports.has(x.id)) {
      const {_id,...fields}=data;
      await TrashReport.updateOne({_id},{$setOnInsert:fields},{upsert:true,runValidators:true,setDefaultsOnInsert:true});
    }
    if ((i+1)%50===0 || i+1===docs.length) console.log(`Reports ready: ${i+1}/${docs.length}`);
  }
  const saved = await TrashReport.find({_id:{$in:ids}}).select("status needsReview wasteType").lean();
  console.log(`Finished: ${accounts.length} accounts (including admin), ${saved.length} reports in ${dbName}.`);
  console.table(counts(saved,x=>x.status));
  console.table(counts(saved,x=>x.wasteType));
  console.log("Reports needing review:",saved.filter(x=>x.needsReview).length);
  console.log(`Admin: ${email(0)}; residents: ${email(1)} to ${email(usersCount)}. Password: your SEED_PASSWORD (not printed).`);
  console.log("All addresses, coordinates, statuses and ownership are simulated. AI predictions are actual for the fixture images, not verified labels or independent evaluation results.");
  console.log("Generate routes in the UI. Existing fixture reports/roles/statuses are retained on rerun.");
} finally {
  await mongoose.disconnect();
}
