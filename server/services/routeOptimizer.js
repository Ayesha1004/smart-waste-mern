const AVG_SPEED_KMH = 30;
const SERVICE_TIME_PER_STOP = 2;
const DEFAULT_OSRM_URL = "https://router.project-osrm.org";
const DEFAULT_MAX_STOPS = 40;
const DEFAULT_MAX_REQUESTS = 12;
const REQUEST_TIMEOUT_MS = 10000;

// Serialize external requests and respect the public demo's 1 request/sec limit.
let requestQueue = Promise.resolve();
let nextRequestAt = 0;
function scheduleRequest(work, intervalMs) {
  const pending = requestQueue.then(async () => {
    const wait = Math.max(0, nextRequestAt - Date.now());
    if (wait) await new Promise(resolve => setTimeout(resolve, wait));
    nextRequestAt = Date.now() + intervalMs;
    return work();
  });
  requestQueue = pending.catch(() => {});
  return pending;
}

function positiveInt(value, fallback) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : fallback;
}

function isCoordinate(point) {
  return Number.isFinite(point?.latitude) && Math.abs(point.latitude) <= 90 &&
    Number.isFinite(point?.longitude) && Math.abs(point.longitude) <= 180;
}

function haversine(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}

// All matrix costs are in km. Rows are origins, columns are destinations.
// Road distances can be asymmetric (e.g. one-way streets).
function loopCost(order, matrix) {
  let total = 0;
  let previous = 0;
  for (const index of order) {
    total += matrix[previous][index];
    previous = index;
  }
  return total + matrix[previous][0];
}

function nearestNeighbor(matrix) {
  const remaining = new Set(Array.from({ length: matrix.length - 1 }, (_, i) => i + 1));
  const order = [];
  let previous = 0;
  while (remaining.size) {
    let best = null;
    let min = Infinity;
    for (const i of remaining) {
      if (matrix[previous][i] < min) {
        min = matrix[previous][i];
        best = i;
      }
    }
    if (best === null) throw new Error("A stop is unreachable");
    order.push(best);
    remaining.delete(best);
    previous = best;
  }
  return order;
}

function apply2Opt(initialOrder, matrix) {
  let order = [...initialOrder];
  let cost = loopCost(order, matrix);
  // Full directed loop cost, not the symmetric 2-opt shortcut.
  // Includes reversals involving the first stop while keeping depot fixed.
  for (let pass = 0; pass < 50; pass++) {
    let improved = false;
    for (let i = 0; i < order.length - 1; i++) {
      for (let k = i + 1; k < order.length; k++) {
        const candidate = [
          ...order.slice(0, i),
          ...order.slice(i, k + 1).reverse(),
          ...order.slice(k + 1),
        ];
        const candidateCost = loopCost(candidate, matrix);
        if (candidateCost < cost - 1e-8) {
          order = candidate;
          cost = candidateCost;
          improved = true;
        }
      }
    }
    if (!improved) break;
  }
  return order;
}

function optimizeIndices(matrix) {
  return apply2Opt(nearestNeighbor(matrix), matrix);
}

function cityCenterDistance(points, depot) {
  const average = points.reduce((sum, p) => ({
    latitude: sum.latitude + p.latitude / points.length,
    longitude: sum.longitude + p.longitude / points.length,
  }), { latitude: 0, longitude: 0 });
  return haversine(depot, average);
}

function groupTrips(points, depot, depotCity, maxStops) {
  const grouped = new Map();
  for (const point of points) {
    const city = (point.city || "Unknown").trim() || "Unknown";
    const key = city.toLowerCase();
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(point);
  }
  const depotKey = depotCity.trim().toLowerCase();
  const cityGroups = [...grouped.entries()].sort(([a, ap], [b, bp]) => {
    if (a === depotKey && b !== depotKey) return -1;
    if (b === depotKey && a !== depotKey) return 1;
    return cityCenterDistance(ap, depot) - cityCenterDistance(bp, depot);
  });
  const trips = [];
  for (const [, cityPoints] of cityGroups) {
    // Retain original proximity-based partitioning; optimize each trip on the road network.
    const sorted = cityPoints.length > maxStops
      ? [...cityPoints].sort((a, b) => haversine(depot, a) - haversine(depot, b))
      : cityPoints;
    for (let i = 0; i < sorted.length; i += maxStops) {
      trips.push(sorted.slice(i, i + maxStops));
    }
  }
  return trips;
}

function coordsString(points) {
  // OSRM uses longitude,latitude; Leaflet instead uses latitude,longitude.
  return points.map(p => `${p.longitude},${p.latitude}`).join(";");
}

function latLng(p) {
  return [p.latitude, p.longitude];
}

function fallbackTrip(points, depot, reason) {
  const locations = [depot, ...points];
  const matrix = locations.map(a => locations.map(b => haversine(a, b)));
  const order = optimizeIndices(matrix);
  const stops = order.map(i => locations[i]);
  const totalDistance = loopCost(order, matrix);
  return {
    stops,
    geometry: [depot, ...stops, depot].map(latLng),
    routingMode: "estimated",
    fallbackReason: reason,
    totalDistance,
    estimatedTime: totalDistance / AVG_SPEED_KMH * 60 + stops.length * SERVICE_TIME_PER_STOP,
  };
}

async function roadTrip(points, depot, request) {
  const locations = [depot, ...points];
  const table = await request(
    `/table/v1/driving/${coordsString(locations)}?annotations=distance&generate_hints=false`
  );
  const rawMatrix = table.distances;
  if (!Array.isArray(rawMatrix) || rawMatrix.length !== locations.length ||
      rawMatrix.some(row => !Array.isArray(row) || row.length !== locations.length ||
        row.some(value => !Number.isFinite(value) || value < 0))) {
    throw new Error("Incomplete road-distance matrix (one or more stops unreachable)");
  }
  const matrix = rawMatrix.map(row => row.map(m => m / 1000));
  const order = optimizeIndices(matrix);
  const stops = order.map(i => locations[i]);
  const path = [depot, ...stops, depot];
  const data = await request(
    `/route/v1/driving/${coordsString(path)}?overview=full&geometries=geojson&steps=false&generate_hints=false`
  );
  const result = data.routes?.[0];
  const raw = result?.geometry?.coordinates;
  if (!Array.isArray(raw) || raw.length < 2 ||
      raw.some(pair => !Array.isArray(pair) || !isCoordinate({ latitude: pair[1], longitude: pair[0] })) ||
      !Number.isFinite(result.distance) || result.distance < 0 ||
      !Number.isFinite(result.duration) || result.duration < 0) {
    throw new Error("Routing service returned invalid geometry or travel metrics");
  }
  // A road route ends at snapped road positions, not necessarily the exact waste pins.
  if (!Array.isArray(data.waypoints) || data.waypoints.length !== path.length ||
      data.waypoints.some(w => !Number.isFinite(w.distance) || w.distance > 300)) {
    throw new Error("One or more stops are too far from a routable road");
  }
  return {
    stops,
    geometry: raw.map(([lng, lat]) => [lat, lng]),
    routingMode: "road",
    fallbackReason: "",
    totalDistance: result.distance / 1000,
    estimatedTime: result.duration / 60 + stops.length * SERVICE_TIME_PER_STOP,
  };
}

/**
 * Async road-based optimizer. Keeps the existing stops/distance/time fields.
 * Each trip starts/ends at depot and respects capacity plus routing batch limit.
 * Capacity counts stops, not measured truck weight or volume.
 * Options are dependency injection for tests; normal callers use environment config.
 */
export async function optimizeRoute(points, depot, depotCity = "Karachi", vehicleCapacity = 0, options = {}) {
  if (!Array.isArray(points)) throw new TypeError("Points must be an array");
  if (!isCoordinate(depot) || points.some(p => !isCoordinate(p))) {
    throw new TypeError("Invalid depot or stop coordinates");
  }
  if (!Number.isSafeInteger(vehicleCapacity) || vehicleCapacity < 0) {
    throw new TypeError("Invalid vehicle capacity");
  }
  if (!points.length) return {
    stops: [], trips: [], depot, totalDistance: 0, estimatedTime: 0, routingMode: "estimated",
  };
  const maxStops = positiveInt(options.maxStops ?? process.env.OSRM_MAX_STOPS, DEFAULT_MAX_STOPS);
  const maxRequests = positiveInt(options.maxRequests ?? process.env.OSRM_MAX_REQUESTS, DEFAULT_MAX_REQUESTS);
  const limit = vehicleCapacity > 0 ? Math.min(vehicleCapacity, maxStops) : maxStops;
  const baseUrl = String(options.baseUrl ?? process.env.OSRM_BASE_URL ?? DEFAULT_OSRM_URL).replace(/\/+$/, "");
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const intervalMs = options.intervalMs ?? 1100;
  let requests = 0;
  let unavailable = false;
  async function request(path) {
    if (requests >= maxRequests) throw new Error("Routing request budget reached");
    requests++;
    return scheduleRequest(async () => {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), REQUEST_TIMEOUT_MS);
      try {
        const response = await fetchImpl(baseUrl + path, { signal: abort.signal });
        if (!response.ok) {
          // Stop additional upstream calls on quota, network or service errors.
          if (response.status === 429 || response.status >= 500) unavailable = true;
          throw new Error(`Routing service HTTP ${response.status}`);
        }
        const data = await response.json();
        if (data.code !== "Ok") throw new Error(`Routing service: ${data.code || "invalid response"}`);
        return data;
      } catch (error) {
        if (error.name === "AbortError" || error instanceof TypeError) unavailable = true;
        throw error;
      } finally {
        clearTimeout(timer);
      }
    }, intervalMs);
  }
  const trips = [];
  const stops = [];
  for (const group of groupTrips(points, depot, depotCity, limit)) {
    let result;
    if (unavailable || requests + 2 > maxRequests) {
      result = fallbackTrip(group, depot, unavailable ? "Routing service unavailable" : "Routing request budget reached");
    } else {
      try {
        result = await roadTrip(group, depot, request);
      } catch (error) {
        console.warn("Road routing fallback:", error.message);
        result = fallbackTrip(group, depot, error.message || "Road routing failed");
      }
    }
    const tripNumber = trips.length + 1;
    const stopSequences = result.stops.map((stop) => {
      const sequence = stops.length + 1;
      stops.push({ ...stop, sequence, tripNumber });
      return sequence;
    });
    trips.push({
      tripNumber,
      stopSequences,
      geometry: result.geometry,
      routingMode: result.routingMode,
      fallbackReason: result.fallbackReason,
      totalDistance: result.totalDistance,
      estimatedDuration: result.estimatedTime,
    });
  }
  const roadCount = trips.filter(trip => trip.routingMode === "road").length;
  return {
    stops,
    trips,
    depot,
    routingMode: roadCount === trips.length ? "road" : roadCount ? "mixed" : "estimated",
    totalDistance: trips.reduce((sum, trip) => sum + trip.totalDistance, 0),
    estimatedTime: trips.reduce((sum, trip) => sum + trip.estimatedDuration, 0),
  };
}
