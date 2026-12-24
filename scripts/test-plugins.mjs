// Review the selected checkout before running. No install, CLI, account or posting.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, readFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = fileURLToPath(new URL('../', import.meta.url));
const { plugins } = JSON.parse(readFileSync(join(root, 'catalog.json'), 'utf8'));
const selected = new Set(process.argv.slice(2));
for (const id of selected) assert(plugins.some(p => p.id === id), 'Unknown package');
const temp = mkdtempSync(join(tmpdir(), 'chatfish-test-'));
let passed = 0, tried = 0;
try {
  for (const p of plugins) {
    if (selected.size && !selected.has(p.id)) continue;
    assert.match(p.id, /^[a-z0-9-]+$/);
    assert.equal(p.path, 'plugins/' + p.id);
    const fixture = join(temp, p.id);
    mkdirSync(fixture);
    for (const [name, expected] of Object.entries(p.sha256)) {
      assert.match(name, /^[A-Za-z0-9.-]+$/);
      assert.equal(dirname(resolve(fixture, name)), fixture);
      const copy = join(fixture, name);
      copyFileSync(join(root, p.path, name), copy);
      assert.equal(createHash('sha256').update(readFileSync(copy)).digest('hex'), expected);
    }
    const child = spawnSync(process.execPath, ['--test','--test-reporter=tap','test.mjs'], {
      cwd: fixture, encoding:'utf8', timeout:30000,
      env: { ...Object.fromEntries(Object.entries(process.env).filter(([k]) =>
        /^(PATH|SystemRoot|WINDIR|ComSpec|PATHEXT)$/i.test(k))), TEMP:temp, TMP:temp, TMPDIR:temp }
    });
    assert.equal(child.status, 0, child.error?.message || child.stdout + child.stderr);
    const n = Number(child.stdout.match(/^# pass (\d+)/m)?.[1]);
    assert(n > 0 && /^# skipped 0$/m.test(child.stdout), 'Expected executed tests');
    // Run the exact catalog example with a fresh, private directory.
    const variable = p.host.directoryVariable;
    if (variable) {
      assert.equal(variable, 'CHATFISH_' + p.id.toUpperCase().replaceAll('-', '_') + '_DIR');
      const dir = join(temp, p.id + '-store');
      mkdirSync(dir);
      process.env[variable] = dir;
    }
    const plugin = await import(pathToFileURL(join(fixture,'index.js')).href);
    const defs = [];
    plugin.apply({tools:{register:def => defs.push(def)}});
    assert.equal(defs.length,1);
    assert.equal(defs[0].name,p.tool);
    const actual = await defs[0].execute(p.example.input);
    assert.deepEqual(JSON.parse(actual),p.example.expectedJson);
    passed += n;
    tried++;
    console.log(p.id, n, 'tests + example OK');
  }
} finally {
  assert.equal(dirname(temp), resolve(tmpdir()));
  rmSync(temp,{recursive:true,force:true});
}
console.log(tried,'packages,',passed,'tests passed');
