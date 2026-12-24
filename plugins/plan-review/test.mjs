import assert from "node:assert/strict";
import test from "node:test";
import { apply } from "./index.js";

const defs = [];
apply({ tools: { register: def => defs.push(def) } });
const [def] = defs;
const example = {
  "id": "kite",
  "kind": "memo",
  "now": 2000000100,
  "due": 2000000000,
  "expires": 2000000300,
  "status": "pending",
  "reservedIds": [],
  "humanWaiting": true,
  "authorized": true,
  "quiet": false,
  "busy": false,
  "windowOpen": true,
  "interestReady": true,
  "gapReached": true,
  "appointment": false
};
async function call(args) { return JSON.parse(await def.execute(args)); }

test("Registers one tool and reproduces the example without modifying the input", async () => {
  assert.equal(defs.length, 1);
  assert.equal(def.name, "plan_review");
  const copy = structuredClone(example);
  assert.deepEqual(await call(example), {"decision":"defer","reason":"human-first"});
  const text = await def.execute(example);
  assert.deepEqual(def.output.render(example, text), [{ type: "text", text }]);
  assert.deepEqual(example, copy);
});

test("Rejects missing, extra and invalid arguments", async () => {
  for (const bad of [null, {}, []]) await assert.rejects(call(bad));
  for (const changes of [
    { extra: true }, { due: example.expires }, { now: -1 }, { expires: 2 ** 53 }, { due: 1.1 },
    { status: "queued" }, { humanWaiting: "false" }, { id: " " }, { reservedIds: [42] },
    { reservedIds: Array(101).fill("a") }, { interestReady: undefined }
  ]) await assert.rejects(call({ ...example, ...changes }));
});

test("Stops retries, checks authority and applies the half-open time interval", async () => {
  const check = args => call({ ...example, humanWaiting: false, ...args });
  for (const [args, reason] of [
    [{ reservedIds: ["kite"] }, "duplicate"], [{ authorized: false }, "no-permission"],
    [{ status: "cancelled" }, "cancelled"], [{ status: "done" }, "done"],
    [{ now: example.expires }, "expired"]
  ]) assert.deepEqual(await check(args), { decision: "skip", reason });
  assert.deepEqual(await check({ status: "uncertain", reservedIds: ["kite"] }),
    { decision: "review", reason: "check-receipt" });
  assert.equal((await check({ now: example.due - 1 })).reason, "early");
  assert.equal((await check({ now: example.due })).decision, "candidate");
});

test("Checks quiet time, capacity and memo conditions without consuming a reservation", async () => {
  const check = args => call({ ...example, humanWaiting: false, ...args });
  for (const [args, reason] of [
    [{ quiet: true }, "quiet"], [{ busy: true }, "busy"], [{ windowOpen: false }, "window-closed"],
    [{ appointment: true }, "appointment"], [{ gapReached: false }, "too-soon"],
    [{ interestReady: false }, "low-interest"], [{ humanWaiting: true, quiet: true }, "human-first"]
  ]) assert.deepEqual(await check(args), { decision: "defer", reason });
  const plan = { kind: "plan", appointment: true, interestReady: false, gapReached: false };
  assert.deepEqual(await check(plan), { decision: "candidate", reason: "plan" });
  assert.deepEqual(await check({}), { decision: "candidate", reason: "memo" });
  assert.deepEqual(await check({}), { decision: "candidate", reason: "memo" });
});
