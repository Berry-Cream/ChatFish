import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { apply } from "./index.js";

const variable = "CHATFISH_NOTEBOOK_DIR";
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
  assert.equal(def.name, "chatfish_notebook");
  return async args => {
    const text = await def.execute(args);
    assert.deepEqual(def.output.render(args, text), [{ type: "text", text }]);
    return JSON.parse(text);
  };
}

test("Reproduces the empty example in an isolated directory", async t => {
  const dir = emptyDirectory(t);
  assert.deepEqual(await register(dir)(example), { items: [], next: null });
  assert.deepEqual(readdirSync(dir), ["notebook.sqlite"]);
});

test("Rejects missing configuration, caller paths and invalid arguments", async t => {
  const dir = emptyDirectory(t);
  for (const root of [undefined, ".", join(dir, "missing")])
    await assert.rejects(register(root)(example), /CHATFISH_NOTEBOOK_DIR/);
  const call = register(dir);
  for (const args of [null, [], {}, { action: "constructor" }, { ...example, path: "." },
    { ...example, offset: -1 }, { ...example, revision: 2 }, { action: "search" },
    ...["", " ", "\0", "\ud800", "🍃".repeat(201), 1].map(query => ({ ...example, query }))])
    await assert.rejects(call(args));
  assert.deepEqual(readdirSync(dir), []);
});

test("Finds and pages through a draft by Unicode code point", async t => {
  const dir = emptyDirectory(t), title = "Moon garden", text = "🍃".repeat(4000) + "池";
  const create = { action: "create", title, text };
  const call = register(dir);
  assert.deepEqual(await call(create), { title, revision: 1 });
  await assert.rejects(call(create), /exists/);
  const read = { action: "read", title };
  const first = await register(dir)(read);
  assert.equal(first.next, 4000);
  assert.equal(first.size, 4001);
  assert.equal((await call({ ...read, offset: first.next })).text, "池");
  assert.equal((await call({ ...example, query: "池" })).items[0].position, 4000);
  assert.equal((await register(emptyDirectory(t))(example)).items.length, 0);
});

test("Rejects stale edits and oversized appends without damaging the note", async t => {
  const call = register(emptyDirectory(t)), title = "Seed";
  await call({ action: "create", title, text: "Rain" });
  const edit = { action: "append", title, revision: 1, text: "\nSun" };
  assert.equal((await call(edit)).revision, 2);
  await assert.rejects(call(edit), /conflict/);
  await assert.rejects(call({ ...edit, revision: 2, text: "x".repeat(100000) }), /exceeds/);
  assert.equal((await call({ action: "read", title })).text, "Rain\nSun");
  await call({ ...edit, action: "replace", revision: 2, text: "Wind" });
  assert.equal((await call({ action: "list" })).items[0].revision, 3);
  assert.equal((await call({ action: "read", title })).text, "Wind");
});
