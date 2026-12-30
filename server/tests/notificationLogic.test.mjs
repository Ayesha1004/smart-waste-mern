// Dependency-free logic checks with isolated fake models; not an Atlas/socket E2E test.
// Run from the extracted directory: node --experimental-vm-modules --test tests/notificationLogic.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import crypto from "node:crypto";

async function load(relative, mocks) {
  const context = vm.createContext({ Date, Map, Set, String, Error });
  const source = await readFile(new URL(relative, import.meta.url), "utf8");
  const mod = new vm.SourceTextModule(source, { context });
  await mod.link(async name => {
    const exported = mocks[name] || mocks[`node:${name}`];
    assert.ok(exported, name);
    return new vm.SyntheticModule(Object.keys(exported), function () {
      for (const [key, value] of Object.entries(exported)) this.setExport(key, value);
    }, { context });
  });
  await mod.evaluate();
  return mod.namespace;
}
test("only authenticated one-use ticket joins owner's room; emit has no report data", async () => {
  let middleware, connection, emitted;
  class FakeServer {
    use(fn) { middleware = fn; }
    on(event, fn) { if (event === "connection") connection = fn; }
    to(room) { return { emit: (...args) => { emitted = [room, ...args]; } }; }
  }
  const svc = await load("../server/services/notificationSocket.js", {
    "node:crypto": { default: crypto },
    "socket.io": { Server: FakeServer },
  });
  svc.initNotificationSocket({}, ["http://localhost:5173"]);
  const tryConnect = auth => {
    const s = { handshake: { auth }, data: {}, join(room) { this.room = room; } };
    let error;
    middleware(s, err => { error = err; });
    if (!error) connection(s);
    return { s, error };
  };
  assert.ok(tryConnect({ userId: "victim" }).error);
  const ticket = svc.issueSocketTicket("owner");
  assert.equal(tryConnect({ ticket, userId: "victim" }).s.room, "resident-notifications:owner");
  assert.ok(tryConnect({ ticket }).error);
  svc.notifyUser("owner");
  assert.deepEqual(emitted, ["resident-notifications:owner", "notifications:changed"]);
});

test("status changes persist notifications and emit only after commit", async () => {
  let rows = [
    { _id: "a", userId: "resident1", status: "Pending" },
    { _id: "b", userId: "resident2", status: "InProgress" },
  ];
  const updates = [], inserted = [], emissions = [];
  let committed = false;
  let shouldFail = false;
  const session = {
    async withTransaction(fn) { committed = false; await fn(); if (shouldFail) throw Error("aborted"); committed = true; },
    async endSession() {},
  };
  const TrashReport = {
    find(filter) {
      assert.equal(filter.$and[1].status.$ne, "InProgress");
      return { select() { return this; }, session(s) { assert.equal(s, session); return this; }, async lean() { return rows.filter(r => r.status !== "InProgress"); } };
    },
    async updateMany(filter, update, options) { assert.equal(options.session, session); updates.push([filter, update]); },
  };
  const svc = await load("../server/services/reportStatusNotifications.js", {
    mongoose: { default: { startSession: async () => session } },
    "../models/TrashReport.js": { default: TrashReport },
    "../models/Notification.js": { default: { async init() {}, async insertMany(docs, opts) { assert.equal(opts.session, session); inserted.push(...docs); } } },
    "./notificationSocket.js": { notifyUser(id) { assert.ok(committed); emissions.push(id); } },
  });
  const work = async s => ({ notifications: await svc.changeReportStatuses({}, "InProgress", s) });
  const result = await svc.runStatusTransaction(work);
  assert.equal(result.notifications.length, 1);
  assert.equal(inserted[0].userId, "resident1");
  assert.equal(inserted[0].status, "InProgress");
  assert.deepEqual(emissions, ["resident1"]);
  assert.equal(updates[0][0]._id.$in.length, 1);
  shouldFail = true;
  await assert.rejects(svc.runStatusTransaction(work), /aborted/);
  assert.equal(emissions.length, 1);
  shouldFail = false;
  rows = rows.map(r => ({ ...r, status: "InProgress" }));
  await svc.runStatusTransaction(work);
  assert.equal(emissions.length, 1);
});
