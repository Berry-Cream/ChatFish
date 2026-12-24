import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { apply } from "./index.js";

const variable = "CHATFISH_BOOKSHELF_DIR";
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
  assert.equal(def.name, "chatfish_bookshelf");
  return async args => {
    const text = await def.execute(args);
    assert.deepEqual(def.output.render(args, text), [{ type: "text", text }]);
    return JSON.parse(text);
  };
}

test("Reproduces the empty example in an isolated directory", async t => {
  const dir = emptyDirectory(t);
  assert.deepEqual(await register(dir)(example), { items: [], next: null });
  assert.deepEqual(readdirSync(dir), ["bookshelf.sqlite"]);
});

test("Rejects missing configuration, caller paths and invalid arguments", async t => {
  const dir = emptyDirectory(t);
  for (const root of [undefined, ".", join(dir, "missing")])
    await assert.rejects(register(root)(example), /CHATFISH_BOOKSHELF_DIR/);
  const call = register(dir);
  for (const args of [null, [], {}, { action: "constructor" }, { ...example, path: "." },
    { ...example, offset: -1 }, { ...example, revision: 2 }, { action: "search" },
    ...["", " ", "\0", "\ud800", "🍃".repeat(201), 1].map(query => ({ ...example, query }))])
    await assert.rejects(call(args));
  assert.deepEqual(readdirSync(dir), []);
});

test("Requires a unique HTTPS source and persists notes across loads", async t => {
  const dir = emptyDirectory(t), call = register(dir);
  const add = { action: "add", title: "Moon garden", note: "Night bloom", source: "https://example.org" };
  for (const source of ["", "file:///page", "http://example.org", "https://reader@example.org"])
    await assert.rejects(call({ ...add, source }));
  const { source } = await call(add);
  assert.equal(source, "https://example.org/");
  await assert.rejects(call({ ...add, source }), /exists/);
  assert.equal((await register(dir)({ action: "read", source })).note, add.note);
  assert.equal((await register(emptyDirectory(t))(example)).items.length, 0);
});

test("Checks revisions, search and recent order across pages", async t => {
  const call = register(emptyDirectory(t)), source = "https://example.org/0";
  for (let i = 0; i <= 10; i++)
    await call({ action: "add", title: "Moon garden", source: "https://example.org/" + i, note: "Night" });
  const first = await call({ action: "recent" });
  assert.equal(first.next, 10);
  assert.equal((await call({ ...example, offset: first.next })).items[0].source, source);
  const edit = { action: "revise", source, title: "Moon garden", revision: 1, note: "Clouds" };
  assert.equal((await call(edit)).revision, 2);
  await assert.rejects(call({ ...edit, note: "Rain" }), /conflict/);
  assert.equal((await call({ action: "recent" })).items[0].source, source);
  assert.equal((await call({ ...example, query: "Clouds" })).items.length, 1);
  assert.equal((await call({ action: "read", source })).note, "Clouds");
});
