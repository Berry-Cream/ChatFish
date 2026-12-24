// Offline repository checks. Run from any directory with Node.js 24.
// No plugin code is imported. Review translations for meaning separately.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { posix as path } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFileSync(root + file, 'utf8');
const files = dir => readdirSync(root + dir, { withFileTypes: true })
  .filter(file => !file.name.startsWith('.') && file.name !== 'node_modules');
const catalog = JSON.parse(read('catalog.json'));
const languages = ['en', 'zh-CN', 'ja'];
const suffix = lang => lang === 'en' ? '' : '.' + lang;
const page = (stem, lang) => stem + suffix(lang) + '.md';
const local = (item, lang) => lang === 'en' ? item : item.locales[lang];
const dirs = files('plugins').filter(e => e.isDirectory()).map(e => e.name);
assert.equal(catalog.defaultLanguage, 'en');
assert.deepEqual(catalog.languages, languages);
assert.deepEqual(dirs.sort(), catalog.plugins.map(p => p.id).sort());
const guides = ['decisions/README', 'decisions/routes', 'decisions/second-role', 'decisions/lessons', 'decisions/context'];
const docs = [...guides, 'FILES', 'WELCOME-AGENTS', 'CONTRIBUTING', 'CREDITS', 'SECURITY', 'PRIVACY', 'ROADMAP', 'CHANGELOG',
  'README', 'AGENTS', 'CLAUDE', 'agent-replies/README', 'skills/README',
  ...catalog.skills.map(s => s.path + '/SKILL'),
  ...catalog.plugins.map(p => p.path + '/README')];

// A mismatched delimiter line makes GitHub render the entire table as prose.
function checkTables(file, body) {
  const lines = body.split('\n');
  const width = line => line.split(/(?<!\\)\|/).length - 2;
  for (const [i, line] of lines.entries()) {
    if (!/^\|(?: *:?-+:? *\|)+\s*$/.test(line)) continue;
    const cols = width(line);
    assert.equal(width(lines[i - 1]), cols, file + ' table header above line ' + (i + 1));
    for (let j = i + 1; lines[j]?.startsWith('|'); j++) {
      assert.equal(width(lines[j]), cols, file + ' table row ' + (j + 1));
    }
  }
}

for (const stem of docs) {
  for (const lang of languages) {
    const file = page(stem, lang);
    const body = read(file);
    checkTables(file, body);
    const links = [...body.matchAll(/\]\(([^)]+)\)/g)].map(match => match[1]);
    for (const target of languages.filter(other => other !== lang)) {
      assert(links.includes(path.basename(page(stem, target))), 'Missing language link in ' + file);
    }
    for (const link of links) {
      if (link.startsWith('https://')) continue;
      const target = path.join(path.dirname(file), link);
      assert(!target.startsWith('../') && !path.isAbsolute(link), 'Invalid path in ' + file);
      read(target);
    }
    if (stem !== 'agent-replies/README') {
      assert(body.includes('Claude Code'), 'Missing maintainer notice in ' + file);
    }
  }
}

for (const lang of languages) {
  const form = 'agent-feedback' + suffix(lang) + '.yml';
  const feedback = local(catalog.feedback, lang);
  const guide = page('agent-replies/README', lang);
  const yaml = read('.github/ISSUE_TEMPLATE/' + form);
  assert.equal(catalog.instructionsByLanguage[lang], page('AGENTS', lang));
  assert.equal(feedback.guide, guide);
  assert(feedback.manualForm.endsWith('?template=' + form));
  assert(read(guide).includes(feedback.manualForm), 'Wrong form in ' + guide);
  assert.deepEqual([...yaml.matchAll(/^    id: (\S+)/gm)].map(m => m[1]),
    ['category', 'plugin', 'decision', 'feedback', 'consent'], 'Feedback fields in ' + form);
  assert.equal((yaml.match(/required: true/g) || []).length, 5);
  const human = 'developer-feedback' + suffix(lang) + '.yml';
  const humanYaml = read('.github/ISSUE_TEMPLATE/' + human);
  assert.deepEqual([...humanYaml.matchAll(/^    id: (\S+)/gm)].map(m => m[1]),
    ['category', 'context', 'details', 'consent']);
  assert.equal((humanYaml.match(/required: true/g) || []).length, 4);
  assert.ok(read(page('CONTRIBUTING', lang)).includes('?template=' + human));
  const home = read(page('README', lang));
  const ui = JSON.parse(read('demo/languages.json'))[lang];
  const banner = 'assets/banner' + suffix(lang) + '.svg';
  assert(home.includes(banner) && read(banner).includes(ui.banner));
  assert(home.includes('(' + page('FILES',lang) + ')') && home.includes('(demo.html)'));
  assert(home.includes('src="assets/hood.jpg"') && home.includes(ui.alt));
  assert(read(page('FILES',lang)).includes(ui.scope));
  assert(read(page('CREDITS',lang)).includes(ui.scope));
  for (const item of catalog.plugins) assert.ok(home.includes('(' + item.path + '/' + page('README', lang) + ')'));
  const sources = read(page('CREDITS', lang));
  const rows = (text) => text.split('\n').filter(line => line.startsWith('| '));
  const groups = rows(home).filter(line => /^\| \d+ \|/.test(line));
  const routes = rows(read(page('decisions/routes', lang))).slice(1);
  assert.equal(groups.length, 14);
  assert.equal(routes.length, groups.length);
  for (const [i, row] of routes.entries()) {
    const actions = row.match(/`(?:qq_|web_|snowluma_)\w+`/g);
    assert.equal(Number(groups[i].split('|')[1]), actions.length);
    assert.ok(row.split('|')[3]?.trim(), 'Missing source for ' + actions[0]);
  }
  for (const plugin of catalog.plugins) {
    const target = '(' + plugin.path + '/' + page('README', lang) + ')';
    assert.equal(rows(sources).filter(row => row.includes(target)).length, 1);
  }
  assert.ok(home.includes('(' + page('decisions/context', lang) + ')'));
  assert.ok(home.includes(catalog.previewVersion));
  assert(read(page('README', lang)).includes('(' + guide + ')'));
}

for (const guide of guides) {
  const sample = lang => {
    const body = read(page(guide, lang));
    const examples = [...body.matchAll(/~~~json\n([\s\S]*?)\n~~~/g)].map(m => JSON.parse(m[1]));
    const actions = [...body.matchAll(/`((?:qq_|web_|snowluma_)\w+)`/g)].map(m => m[1]);
    const sources = [...body.matchAll(/\]\(([^)]+)\)/g)].map(m => m[1]).filter(url => url.startsWith('https://'));
    const lessons = [...body.matchAll(/^### (L\d+) · .+\n\n.+\n\n\*\*.+?\*\*　.+$/gm)].map(m => m[1]);
    return { examples, actions, sources, lessons };
  };
  const first = sample('en');
  for (const lang of languages.slice(1)) assert.deepEqual(sample(lang), first, guide + ' ' + lang);
  if (guide.endsWith('/lessons')) {
    assert.ok(first.lessons.length >= 18);
    assert.equal(new Set(first.lessons).size, first.lessons.length);
    for (const lang of languages) {
      for (const stem of ['README', 'AGENTS', 'decisions/README']) {
        const link = path.relative(path.dirname(stem), page(guide, lang));
        assert.ok(read(page(stem, lang)).includes('](' + link + ')'), page(stem, lang));
      }
    }
  }
  if (guide.endsWith('/routes')) {
    assert.equal(first.actions.length, 57);
    assert.equal(new Set(first.actions).size, first.actions.length);
  }
  if (guide.endsWith('/second-role')) assert.equal(first.examples.length, 2);
}

const installed = files('skills').filter(f => f.isDirectory()).map(f => f.name);
assert.deepEqual(installed.sort(), catalog.skills.map(s => s.id).sort());
for (const skill of catalog.skills) {
  assert.match(skill.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.equal(skill.path, 'skills/' + skill.id);
  const dir = skill.path + '/';
  const expected = ['LICENSE', ...languages.map(lang => page('SKILL', lang))].sort();
  assert.deepEqual(readdirSync(root + dir).sort(), expected);
  assert.deepEqual(Object.keys(skill.sha256).sort(), expected);
  assert.equal(read(dir + 'LICENSE'), read('LICENSE'));
  for (const name of expected) {
    const bytes = readFileSync(root + dir + name);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), skill.sha256[name], dir + name);
  }
  for (const lang of languages) {
    const meta = local(skill, lang);
    const file = page('SKILL', lang);
    const body = read(dir + file);
    assert.equal(meta.guide, file);
    const header = body.match(/^---\nname: ([\w-]+)\ndescription: (.+)\n---\n+# (.+)\n/);
    assert(header, 'Invalid frontmatter in ' + dir + file);
    assert.equal(header[1], skill.id);
    assert.equal(header[2].replace(/^"|"$/g, ''), meta.description);
    assert.equal(header[3], meta.title);
    assert(read(page('skills/README', lang)).includes('(' + skill.id + '/' + file + ')'));
    for (const stem of ['README', 'AGENTS']) {
      assert(read(page(stem, lang)).includes('(' + page('skills/README', lang) + ')'));
    }
  }
}

assert.equal(catalog.autoInstall, false);
assert.equal(catalog.feedback.automaticPosting, false);
assert.equal(catalog.feedback.requires, 'separate-posting-authorization');
assert.equal(new Set(catalog.plugins.map(p => p.tool)).size, catalog.plugins.length);
for (const plugin of catalog.plugins) {
  assert.match(plugin.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.equal(plugin.path, 'plugins/' + plugin.id);
  assert.equal(plugin.package, 'dsh-kit-' + plugin.id);
  assert.equal(!!plugin.host.directoryVariable, plugin.permissions.files);
  for (const k of ['network','subprocess','accounts','telemetry']) assert.equal(plugin.permissions[k], false);
  const dir = plugin.path + '/';
  const pkg = JSON.parse(read(dir + 'package.json'));
  assert.equal(pkg.name, plugin.package);
  assert.equal(pkg.version, plugin.version);
  assert.equal(pkg.description, plugin.purpose);
  assert.equal(read(dir + 'LICENSE'), read('LICENSE'));
  assert.deepEqual(files(dir).map(f => f.name).sort(), Object.keys(plugin.sha256).sort());
  for (const [file, expected] of Object.entries(plugin.sha256)) {
    assert.equal(createHash('sha256').update(read(dir + file)).digest('hex'), expected, dir + file);
  }
  let commands;
  for (const lang of languages) {
    const data = local(plugin, lang);
    const file = page(dir + 'README', lang);
    const body = read(file);
    assert.equal(data.guide, path.basename(file));
    assert(read(page('README', lang)).includes('(' + file + ')'), 'Wrong guide for ' + file);
    for (const value of [data.title, data.purpose, data.limits, plugin.tool, plugin.host.testedComponents]) {
      assert(value && body.includes(value), 'Catalog mismatch in ' + file + ' / ' + value);
    }
    const blocks = [...body.matchAll(/```(json|sh)\n([\s\S]*?)\n```/g)];
    const cases = blocks.filter(m => m[1] === 'json').map(m => JSON.parse(m[2]));
    assert.deepEqual(cases, [plugin.example.input, plugin.example.expectedJson], 'Example in ' + file);
    const shell = blocks.filter(m => m[1] === 'sh').map(m => m[2]);
    assert.equal(shell.length, 2);
    commands ??= shell;
    assert.deepEqual(shell, commands, 'Install and remove commands in ' + file);
  }
}
execFileSync(process.execPath,[root+'scripts/build-demo.mjs','--check'],{stdio:'inherit'});
console.log('Verified ' + docs.length * languages.length + ' pages, 6 forms, ' + dirs.length + ' plugins and ' + installed.length + ' skills.');
