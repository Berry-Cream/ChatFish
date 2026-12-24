import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { apply } from "./index.js";

const variable = "CHATFISH_MEMORY_REVISIONS_DIR";
const example = { action: "search", query: "Moon garden" };

function emptyDirectory(t) {
  const dir = mkdtempSync(join(tmpdir(), "chatfish-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function register(root) {
  const previous = process.env[variable], defs = [];
  try {
    if (root === undefined) delete process.env[variable];
    else process.env[variable] = root;
    apply({ tools: { register: def => defs.push(def) } });
  } finally {
    if (previous === undefined) delete process.env[variable];
    else process.env[variable] = previous;
  }
  assert.equal(defs.length, 1);
  const [def] = defs;
  assert.equal(def.name, "chatfish_memory_revisions");
  return async args => {
    const text = await def.execute(args);
    assert.deepEqual(def.output.render(args, text), [{ type: "text", text }]);
    return JSON.parse(text);
  };
}

test("Reproduces the empty example in an isolated directory", async t => {
  const dir = emptyDirectory(t);
  assert.deepEqual(await register(dir)(example), { items: [], next: null });
  assert.deepEqual(readdirSync(dir), ["memory-revisions.sqlite"]);
});

test("Rejects missing configuration, caller paths and invalid arguments", async t => {
  const dir = emptyDirectory(t);
  for (const root of [undefined, ".", join(dir, "missing")])
    await assert.rejects(register(root)(example), /CHATFISH_MEMORY_REVISIONS_DIR/);
  const call = register(dir);
  for (const args of [null, [], {}, { action: "constructor" }, { ...example, path: "." },
    { ...example, offset: -1 }, { ...example, revision: 2 }, { action: "search" },
    ...["", " ", "\0", "\ud800", "🍃".repeat(201), 1].map(query => ({ ...example, query }))])
    await assert.rejects(call(args));
  assert.deepEqual(readdirSync(dir), []);
});

test("Corrections preserve evidence and recall only the latest fact", async t => {
  const dir = emptyDirectory(t), call = register(dir), key = "Moon garden";
  const record = { action: "record", key, fact: "North gate", source: "Map A" };
  await assert.rejects(call({ ...record, source: "" }));
  await call(record);
  await assert.rejects(call(record), /exists/);
  const edit = { action: "correct", key, fact: "South gate", revision: 1, source: "Map B" };
  assert.equal((await register(dir)(edit)).revision, 2);
  await assert.rejects(call(edit), /conflict/);
  assert.equal((await call({ ...example, query: "North" })).items.length, 0);
  assert.equal((await call(example)).items[0].source, "Map B");
  assert.equal((await register(emptyDirectory(t))(example)).items.length, 0);
});

test("Withdrawal hides previous facts except in explicit history", async t => {
  const call = register(emptyDirectory(t)), key = "Moon garden";
  const record = { action: "record", key, fact: "Open", source: "Guide" };
  await call(record);
  const change = { action: "withdraw", key, source: "Guide retracted", revision: 1 };
  assert.deepEqual(await call(change), { key, revision: 2, withdrawn: true });
  assert.equal((await call({ action: "read", key })).fact, null);
  assert.equal((await call(example)).items.length, 0);
  assert.equal((await call({ ...example, query: "Open" })).items.length, 0);
  await assert.rejects(call(record), /exists/);
  await assert.rejects(call({ ...record, action: "correct", revision: 2 }), /withdrawn/);
  const { items } = await call({ action: "history", key });
  assert.deepEqual(items.map(row => row.source), ["Guide retracted", "Guide"]);
  assert.equal(items[1].fact, "Open");
});
