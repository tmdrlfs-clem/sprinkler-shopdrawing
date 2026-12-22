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
