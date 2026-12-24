import assert from "node:assert/strict";
import test from "node:test";
import { apply } from "./index.js";

const defs = [];
apply({ tools: { register: def => defs.push(def) } });
const [def] = defs;
const example = {
  "text": "A crane at the marsh",
  "positive": [
    [
      "crane",
      "marsh"
    ]
  ],
  "negative": [
    [
      "crane",
      "steel"
    ]
  ]
};
async function call(args) { return JSON.parse(await def.execute(args)); }

test("Registers one tool and reproduces the example without modifying the input", async () => {
  assert.equal(defs.length, 1);
  assert.equal(def.name, "interest_filter");
  const copy = structuredClone(example);
  assert.deepEqual(await call(example), {"decision":"candidate","positive":[0],"negative":[]});
  const text = await def.execute(example);
  assert.deepEqual(def.output.render(example, text), [{ type: "text", text }]);
  assert.deepEqual(example, copy);
});

test("Rejects missing, extra and invalid arguments", async () => {
  for (const bad of [null, {}, []]) await assert.rejects(call(bad));
  for (const changes of [
    { extra: true }, { positive: [["a", " "]] }, { negative: [[]] }, { positive: ["cat"] },
    { text: "a".repeat(2001) }, { positive: Array(21).fill(["a"]) },
    { negative: [Array(5).fill("a")] }, { negative: [["x".repeat(65)]] }
  ]) await assert.rejects(call({ ...example, ...changes }));
});

test("Keeps both sets of evidence when context conflicts", async () => {
  const check = text => call({ ...example, text });
  assert.deepEqual(await check("steel crane near a marsh"),
    { decision: "review", positive: [0], negative: [0] });
  assert.equal((await check("crane")).decision, "review");
  assert.equal((await check("")).decision, "review");
  assert.equal((await check("a steel crane")).decision, "skip");
});

test("Checks ASCII boundaries, normalizes width and treats terms literally", async () => {
  const check = text => call({ text, positive: [["cat"], ["猫"], ["a.*b"]], negative: [] });
  assert.equal((await check("copycat cat_2 axb")).decision, "review");
  assert.deepEqual((await check("ＣＡＴ! 黒猫 a.*b")).positive, [0, 1, 2]);
  assert.deepEqual((await check("cat cat cat")).positive, [0]);
});
