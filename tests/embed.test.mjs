import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCore } from "./harness.mjs";

test("only a PDF saved from here is recognised as carrying marks", () => {
  const A = loadCore();
  const D = "D:20260101120000Z";
  assert.equal(A.call("embedStatus", { ModDate: D }), null);
  assert.equal(A.call("embedStatus", { ModDate: D, Custom: { Other: "x" } }), null);
  assert.deepEqual(A.call("embedStatus", { ModDate: D, Custom: { SprinklerDrafterMarks: D } }), { editedSince: false });
});

test("a PDF changed by another program since is noticed", () => {
  const A = loadCore();
  assert.deepEqual(A.call("embedStatus", { ModDate: "D:20260202120000Z", Custom: { SprinklerDrafterMarks: "D:20260101120000Z" } }),
    { editedSince: true });
});

test("the question counts marks over every page", () => {
  const A = loadCore();
  assert.equal(A.call("marksSummary", { pages: { 1: { heads: [1, 2], measures: [1] }, 3: { heads: [1], obstacles: [1, 2] } } }),
    "3 heads, 1 measurement, 2 obstructions");
});
