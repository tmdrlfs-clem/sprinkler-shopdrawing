import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./harness.mjs";

const mm = 10;                                   // 10 mm a pixel keeps the figures readable
const app = () => loadCore({ scale: mm, autoHeads: false });
const heads = (A, list) => A.run(`page().heads = ${JSON.stringify(list.map(([x, y], i) =>
  ({ id: "h" + i, roomId: null, x, y, type: "sp-drop", auto: false, locked: true })))}; 0`);
const pipe = (A, pts, join = true) => A.run(`(() => { const p = {id:"p1", pts:${JSON.stringify(pts.map(([x, y]) => ({ x, y })))}};
  const j = ${join} ? headsToJoin(p.pts) : []; page().pipes.push(p); j.forEach(h => joinHead(h, p)); return j.map(h => h.id); })()`);
const texts = A => A.run("designPrims(20).texts.map(t => t.txt)");

test("a pipe drawn past heads connects those within reach by flexi", () => {
  const A = app();
  heads(A, [[100, 100], [300, 260], [500, 900]]);
  assert.deepEqual(pipe(A, [[0, 180], [800, 180]]), ["h0", "h1"], "the third is 7.2 m away");
  assert.deepEqual(A.run("page().heads.map(h => h.conn || null)"), ["flexi", "flexi", null]);
  const ends = A.run(`page().heads.slice(0,2).map(h => { const c = flexiCurve(h, page().pipes[0].pts); return [c[0], c[c.length-1]]; })`);
  assert.deepEqual(ends[0], [{ x: 100, y: 180 }, { x: 100, y: 100 }], "from the pipe to the head");
});

test("a head already on a pipe is not taken by the next one", () => {
  const A = app();
  heads(A, [[100, 100]]);
  pipe(A, [[0, 180], [800, 180]]);
  assert.deepEqual(A.run("headsToJoin([{x:0,y:90},{x:800,y:90}]).length"), 0);
});

test("a pipe through a head holds it without a hose", () => {
  const A = app();
  heads(A, [[100, 184]]);
  pipe(A, [[0, 180], [800, 180]]);
  assert.deepEqual(A.run("(h => [h.conn, h.y, h.s])(page().heads[0])"), ["on", 180, 100]);
});

test("lengths run from tap to tap and break at a bend", () => {
  const A = app();
  heads(A, [[100, 100], [690, 100]]);
  pipe(A, [[100, 180], [690, 180]]);
  assert.deepEqual(texts(A), ["5,900"], "a 5.9 m run between the two heads, no stub ends");
  A.run(`page().pipes = []; page().heads.forEach(h => { delete h.pipeId; }); 0`);
  heads(A, []);
  pipe(A, [[0, 0], [300, 0], [300, 210]], false);
  assert.deepEqual(texts(A), ["3,000", "2,100"]);
});

test("moving a pipe carries the heads on it; deleting it frees them", () => {
  const A = app();
  heads(A, [[100, 180]]);
  pipe(A, [[0, 180], [800, 180]]);
  A.run(`(p => { p.pts.forEach(q => q.y += 50); pipeMoved(p); })(page().pipes[0])`);
  assert.equal(A.run("page().heads[0].y"), 230);
  A.run("dropPipe('p1')");
  assert.deepEqual(A.run("[page().heads.length, ownDims(page().heads[0]), page().pipes.length]"), [1, false, 0]);
});

test("measurements can be turned off", () => {
  const A = app();
  heads(A, [[100, 100], [690, 100]]);
  pipe(A, [[100, 180], [690, 180]]);
  A.run("page().heads[0].meas = [{axis:'x', at:400}]; 0");
  assert.deepEqual(texts(A), ["5,900", "3,000"]);
  A.run("design().measPipe = false; design().measHead = false; 0");
  assert.deepEqual(texts(A), []);
});

/* A picture of a room 6 x 5 m: thick wall left, double-line wall right and
   top, nothing below. */
function picture() {
  const w = 900, h = 700, dark = new Uint8Array(w * h);
  const box = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) dark[y * w + x] = 1; };
  box(90, 100, 100, 600);                         // solid, 100 mm thick
  box(700, 100, 702, 600); box(712, 100, 714, 600);      // two lines 120 apart
  box(100, 100, 700, 102); box(100, 112, 700, 114);
  return { w, h, dark, box };
}
const ahead = (A, m, x, y, dx, dy) => { A.ctx.__m = m; return A.run(`wallAhead(__m, {x:${x},y:${y}}, ${dx}, ${dy}, ${mm})`); };

test("walls are found in the picture, solid or drawn as two lines", () => {
  const A = app(), m = picture();
  assert.equal(ahead(A, m, 300, 300, -1, 0), 201, "to the near face of the solid wall");
  assert.equal(ahead(A, m, 300, 300, 1, 0), 400);
  assert.equal(ahead(A, m, 300, 300, 0, 1), null, "nothing drawn below");
});

test("lights, labels and ceiling grid lines are not walls", () => {
  const A = app(), m = picture();
  m.box(400, 290, 440, 310);                      // a 400 mm label
  m.box(360, 260, 361, 340);                      // a door leaf, thin and alone
  for (let x = 160; x < 700; x += 60) m.box(x, 114, x + 1, 600);   // a 600 tile grid
  assert.equal(ahead(A, m, 300, 300, 1, 0), 400);
});

test("an inner wall drawn as one heavy line stops the measurement", () => {
  const A = app(), m = picture();
  m.box(420, 100, 424, 600);                      // 40 mm, not the outer wall behind it
  assert.equal(ahead(A, m, 300, 300, 1, 0), 120);
});

test("a head is measured once each way, to the nearer wall", () => {
  const A = app();
  A.ctx.__m = picture();
  assert.deepEqual(A.run(`wallMeasures(__m, {x:300,y:300}, ${mm})`), [{ axis: "x", at: 99 }, { axis: "y", at: 113 }]);
});
