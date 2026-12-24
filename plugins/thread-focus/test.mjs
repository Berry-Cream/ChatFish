import assert from "node:assert/strict";
import test from "node:test";
import { apply } from "./index.js";

const defs = [];
apply({ tools: { register: def => defs.push(def) } });
const [def] = defs;
const example = {
  "group": "club",
  "focus": "m3",
  "messages": [
    {
      "group": "club",
      "id": "m1",
      "speaker": "A",
      "topic": "optics"
    },
    {
      "group": "club",
      "id": "m2",
      "speaker": "B",
      "topic": "lunch"
    },
    {
      "group": "club",
      "id": "m3",
      "speaker": "C",
      "replyTo": "m1"
    }
  ]
};
async function call(args) { return JSON.parse(await def.execute(args)); }

test("Registers one tool and reproduces the example without modifying the input", async () => {
  assert.equal(defs.length, 1);
  assert.equal(def.name, "thread_focus");
  const copy = structuredClone(example);
  assert.deepEqual(await call(example), {"decision":"focused","candidates":["optics"],"chain":["m3","m1"],"participants":[{"speaker":"A","ids":["m1"]},{"speaker":"C","ids":["m3"]}]});
  const text = await def.execute(example);
  assert.deepEqual(def.output.render(example, text), [{ type: "text", text }]);
  assert.deepEqual(example, copy);
});

test("Rejects missing, extra and invalid arguments", async () => {
  for (const bad of [null, {}, []]) await assert.rejects(call(bad));
  for (const changes of [
    { extra: true }, { focus: "unknown" }, { group: " " }, { messages: [] },
    { messages: [...example.messages, example.messages[0]] },
    { messages: [{ ...example.messages[2], topic: 1 }] },
    { messages: [{ ...example.messages[2], text: "extra" }] },
    { messages: Array(101).fill(example.messages[2]) }
  ]) await assert.rejects(call({ ...example, ...changes }));
});

test("Follows earlier replies only and keeps the evidence at the focus", async () => {
  const messages = [...example.messages,
    { group: "club", id: "m4", speaker: "A", replyTo: "m3" },
    { group: "club", id: "m5", speaker: "D", topic: "optics" }];
  const result = await call({ ...example, messages, focus: "m4" });
  assert.deepEqual(result.chain, ["m4", "m3", "m1"]);
  assert.deepEqual(result.participants, [
    { speaker: "A", ids: ["m1", "m4"] }, { speaker: "C", ids: ["m3"] }
  ]);
  messages[0] = { ...messages[0], group: "other" };
  const missing = await call({ ...example, messages, focus: "m4" });
  assert.equal(missing.decision, "missing-source");
  assert.deepEqual(missing.participants, []);
});

test("Preserves conflicts and refuses to infer a topic from identity alone", async () => {
  const [first, second, last] = example.messages;
  const check = (...messages) => call({ ...example, messages });
  const conflict = await check(first, second, { ...last, topic: "lunch" });
  assert.equal(conflict.decision, "ambiguous");
  assert.deepEqual(conflict.participants, []);
  const short = { group: "club", id: "m3", speaker: "A" };
  assert.equal((await check(first, short)).decision, "unresolved");
  const split = await check(first, { ...second, speaker: "A" }, short);
  assert.deepEqual(split.candidates, ["optics", "lunch"]);
  assert.equal(split.decision, "ambiguous");
  assert.deepEqual(split.participants, []);
});
