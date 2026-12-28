import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
// Load as ESM independently of the surrounding project's package.json.
const source = await readFile(new URL("../server/services/routeOptimizer.js", import.meta.url), "utf8");
const { optimizeRoute } = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
const depot = { latitude: 25.027917, longitude: 67.026833 };
const points = [
  { latitude: 25.01, longitude: 67.01, reportId: "a", city: "Karachi" },
  { latitude: 25.02, longitude: 67.02, reportId: "b", city: "Karachi" },
  { latitude: 25.03, longitude: 67.03, reportId: "c", city: "Karachi" },
  { latitude: 25.04, longitude: 67.04, reportId: "d", city: "Hyderabad" },
];
function mockOSRM({ fail = false, invalidMatrix = false, snapDistance = 0 } = {}) {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (fail) return { ok: false, status: 503 };
    const coords = url.split("/").at(-1).split("?")[0].split(";").map(c => c.split(",").map(Number));
    if (url.includes("/table/")) {
      const matrix = coords.map((_, i) => coords.map((_, j) => i === j ? 0 : ((j === (i + 1) % coords.length) ? 100 : 10000)));
      if (invalidMatrix) matrix[0][1] = null;
      return { ok: true, json: async () => ({ code: "Ok", distances: matrix }) };
    }
    const geometry = [coords[0], [coords[0][0]+0.001, coords[0][1]+0.002], ...coords.slice(1)];
    return { ok: true, json: async () => ({
      code: "Ok",
      waypoints: coords.map(() => ({distance: snapDistance})),
      routes: [{ geometry: { coordinates: geometry }, distance: 5000, duration: 600 }],
    }) };
  };
  return { fetchImpl, calls, intervalMs: 0 };
}

test("road ordering and metrics use OSRM and include depot return and collection time", async () => {
  const mock = mockOSRM();
  const result = await optimizeRoute(points.slice(0, 3), depot, "Karachi", 0, mock);
  assert.equal(result.routingMode, "road");
  assert.deepEqual(result.stops.map(s => s.reportId), ["a", "b", "c"]);
  assert.deepEqual(result.trips[0].geometry[0], [depot.latitude, depot.longitude]);
  assert.deepEqual(result.trips[0].geometry.at(-1), [depot.latitude, depot.longitude]);
  assert.equal(result.totalDistance, 5);
  assert.equal(result.estimatedTime, 16);
  assert.equal(mock.calls.length, 2);
  assert.ok(mock.calls[1].includes(`${depot.longitude},${depot.latitude};`));
  assert.ok(mock.calls[1].includes(`;${depot.longitude},${depot.latitude}?`));
});

test("2-opt uses directed whole-loop costs and can improve first stop", async () => {
  // Nearest neighbor chooses A first (1 < 2). Swapping makes loop 2+1+1 vs 1+100+100.
  let routeURL;
  const fetchImpl = async url => {
    if (url.includes("/table/")) return { ok:true, json: async () => ({code:"Ok", distances:[[0,1,2],[1,0,100],[100,1,0]]}) };
    routeURL = url;
    const coords = url.split("/").at(-1).split("?")[0].split(";").map(c => c.split(",").map(Number));
    return { ok:true, json: async () => ({code:"Ok", waypoints:coords.map(()=>({distance:0})), routes:[{geometry:{coordinates:coords},distance:4,duration:60}]}) };
  };
  const result = await optimizeRoute(points.slice(0,2), depot, "Karachi", 0, {fetchImpl,intervalMs:0});
  assert.deepEqual(result.stops.map(s=>s.reportId), ["b","a"]);
  assert.ok(routeURL.includes(`;${points[1].longitude},${points[1].latitude};${points[0].longitude},${points[0].latitude};`));
});

test("city groups and capacity partition trips without duplicates", async () => {
  const result = await optimizeRoute(points, depot, "Karachi", 2, mockOSRM());
  assert.deepEqual(result.trips.map(t => t.stopSequences.length), [2,1,1]);
  assert.deepEqual(result.stops.map(s => s.sequence), [1,2,3,4]);
  assert.equal(new Set(result.stops.map(s=>s.reportId)).size,4);
  assert.equal(result.stops.at(-1).city,"Hyderabad");
  assert.equal(result.totalDistance,15);
  assert.equal(result.estimatedTime,38);
});

test("service failure uses labeled Haversine fallback and stops additional requests", async () => {
  const mock = mockOSRM({fail:true});
  const result = await optimizeRoute(points, depot, "Karachi", 2, mock);
  assert.equal(result.routingMode,"estimated");
  assert.equal(mock.calls.length,1);
  assert.equal(result.stops.length,4);
  for(const trip of result.trips) {
    assert.equal(trip.routingMode,"estimated");
    assert.ok(trip.fallbackReason);
    assert.deepEqual(trip.geometry[0],[depot.latitude,depot.longitude]);
    assert.deepEqual(trip.geometry.at(-1),[depot.latitude,depot.longitude]);
  }
});

test("unreachable matrix or excessive snap distance is clearly estimated", async () => {
  for (const opts of [{invalidMatrix:true},{snapDistance:301}]) {
    const result = await optimizeRoute(points.slice(0,1),depot,"Karachi",0,mockOSRM(opts));
    assert.equal(result.routingMode,"estimated");
    assert.ok(result.trips[0].fallbackReason);
  }
});

test("routing budget yields mixed result, with no excess calls", async () => {
  const mock = mockOSRM();
  const result = await optimizeRoute(points,depot,"Karachi",1,{...mock,maxRequests:2});
  assert.equal(result.routingMode,"mixed");
  assert.equal(mock.calls.length,2);
  assert.equal(result.trips[0].routingMode,"road");
  assert.equal(result.trips[1].routingMode,"estimated");
});

test("batch size limits preserve all stops even when capacity is unlimited", async () => {
  const result = await optimizeRoute(points,depot,"Karachi",0,{...mockOSRM(),maxStops:2});
  assert.deepEqual(result.trips.map(t=>t.stopSequences.length),[2,1,1]);
});

test("no stops, invalid coordinates, and invalid capacity", async () => {
  assert.equal((await optimizeRoute([],depot)).stops.length,0);
  await assert.rejects(optimizeRoute([{latitude:91,longitude:0}],depot), /Invalid depot/);
  await assert.rejects(optimizeRoute(points,depot,"Karachi",-1), /capacity/);
});
