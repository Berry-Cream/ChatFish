import assert from "node:assert/strict";
import test from "node:test";
import { apply } from "./index.js";

const defs = [];
apply({ tools: { register: def => defs.push(def) } });
const [def] = defs;
const example = {
  "draft": "🌿 Blue sail, open sea.",
  "recent": [
    "Blue sail!"
  ],
  "minLength": 5
};
async function call(args) { return JSON.parse(await def.execute(args)); }

test("Registers one tool and reproduces the example without modifying the input", async () => {
  assert.equal(defs.length, 1);
  assert.equal(def.name, "expression_check");
  const copy = structuredClone(example);
  assert.deepEqual(await call(example), {"withinDraft":null,"previous":[{"index":0,"draftStart":2,"sourceStart":0,"length":9}]});
  const text = await def.execute(example);
  assert.deepEqual(def.output.render(example, text), [{ type: "text", text }]);
  assert.deepEqual(example, copy);
});

test("Rejects missing, extra and invalid arguments", async () => {
  for (const bad of [null, {}, []]) await assert.rejects(call(bad));
  for (const changes of [
    { extra: true }, { recent: ["x".repeat(601)] }, { recent: [null] }, { recent: Array(13).fill("") },
    { minLength: 0 }, { minLength: 1.5 }, { minLength: 601 }, { draft: "🍃".repeat(601) }
  ]) await assert.rejects(call({ ...example, ...changes }));
});

test("Rejects overlaps and whitespace-only matches, counts Unicode code points", async () => {
  const check = draft => call({ draft, recent: [], minLength: 2 });
  assert.equal((await check("aaa")).withinDraft, null);
  assert.equal((await check("    ")).withinDraft, null);
  assert.deepEqual((await check("🍃山🍃山")).withinDraft, { draftStart: 2, sourceStart: 0, length: 2 });
  assert.equal((await check("🍃".repeat(600))).withinDraft.length, 300);
});

test("Breaks ties by draft position then source position, preserves reply indexes", async () => {
  const result = await call({ draft: "ab:cd", recent: ["AB", "cd ab ab", "ab:cd"], minLength: 2 });
  assert.deepEqual(result.previous, [
    { index: 1, draftStart: 0, sourceStart: 3, length: 2 },
    { index: 2, draftStart: 0, sourceStart: 0, length: 5 }
  ]);
});
