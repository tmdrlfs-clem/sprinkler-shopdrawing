import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCore, rectRoom } from "./harness.mjs";

const mm = 12.37;

test("automatic layout is off in the app: rooms start empty and hand-placed heads stay", () => {
  const A = loadCore({ autoHeads: false });
  assert.equal(A.run("AUTO_HEADS"), false);
  A.run(`page().heads.push({id:"m1", roomId:"r1", x:300, y:300, type:"sp-drop", auto:false, locked:true})`);
  const { heads } = A.layout({ id: "r1", hazard: "OH1", polygon: rectRoom(12000, 8000, mm), ceiling: "tile" });
  assert.deepEqual(heads.map(h => h.id), ["m1"]);
});

const place = (A, pts) => A.run(`page().heads = ${JSON.stringify(pts.map(([x, y], i) =>
  ({ id: "h" + i, roomId: null, x: x / mm, y: y / mm, type: "sp-drop", auto: false, locked: true })))}`);

test("heads with no room are checked against each other", () => {
  const A = loadCore({ autoHeads: false });
  place(A, [[1000, 1000], [2500, 1000], [9000, 1000]]);
  const a = A.call("analyseSheet");
  assert.deepEqual(a.closeHeads, ["h0", "h1"], "1.5 m apart is under the 2 m minimum");
  assert.ok(Math.abs(a.minSpacing - 1.5) < 1e-6);
  assert.ok(a.flags.some(f => /not been marked as checked/.test(f)), "the unverified warning stays");
});

test("a head with no room is flagged on a marked obstruction", () => {
  const A = loadCore({ autoHeads: false });
  place(A, [[1000, 1000], [5000, 1000]]);
  A.run(`page().obstacles = [{id:"o", polygon:${JSON.stringify(rectRoom(400, 400, mm, 4900, 900))}}]`);
  assert.deepEqual(A.call("analyseSheet").blockedHeads, ["h1"]);
});

test("heads with no room are dimensioned to the next head, not across the building", () => {
  const A = loadCore({ autoHeads: false });
  place(A, [[1000, 1000], [4600, 1000], [20000, 1000]]);
  const dims = i => A.run(`headWallDims(page().heads[${i}], openSheet()).map(d => Math.round(d.t * page().scale))`);
  assert.deepEqual(dims(0), [3600]);
  assert.deepEqual(dims(1), [3600]);
  assert.deepEqual(dims(2), []);
});
