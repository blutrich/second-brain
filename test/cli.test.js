import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readNotes } from '../src/vault.js';

const entry = fileURLToPath(new URL('../src/cli.js', import.meta.url));
const setup = { vault: '~/My notes', tools: ['codex', 'claude'], coach: true };

function fresh(t) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'starter-cli-')));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const vault = join(home, 'My notes');
  const settings = join(home, '.config/second-brain/config.json');
  function run(command, input, code = 0) {
    const result = spawnSync(process.execPath, [entry, ...command.split(' ')], {
      cwd: home, input: JSON.stringify(input), encoding: 'utf8', timeout: 10000,
      env: { HOME: home, USERPROFILE: home, PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
    });
    assert.ifError(result.error);
    assert.equal(result.status, code, command + ': ' + result.stderr);
    if (code) return result.stderr;
    return JSON.parse(result.stdout);
  }
  return { home, vault, run, settings };
}

test('preview lists actual note paths and both tools without creating anything', t => {
  const { home, run, vault, settings } = fresh(t);
  const plan = run('setup --stdin --dry-run', setup);
  assert.ok(plan.files.includes('Home.md') && plan.files.includes('Coach/Profile.md'));
  assert.equal(plan.skills.length, 4);
  for (const path of [vault, settings, ...plan.skills]) assert.equal(existsSync(path), false);
  assert.deepEqual(run('setup --stdin', setup), plan);
  for (const target of plan.skills) {
    const path = readFileSync(join(target, '..', 'starter-path.txt'), 'utf8').trim();
    assert.equal(realpathSync(join(path, 'src/cli.js')), realpathSync(entry));
  }
  // Simulate interruption after a partial install, before the settings file was saved.
  const original = readNotes(vault);
  renameSync(settings, settings + '.old');
  renameSync(dirname(plan.skills[0]), join(home, 'moved-skill'));
  const retry = run('setup --stdin', setup);
  assert.deepEqual(retry.skills, [plan.skills[0]]);
  assert.deepEqual(retry.files, []);
  assert.deepEqual(readNotes(vault), original);
  assert.deepEqual(run('doctor').missingSkills, []);
});

test('invalid options fail before a write, including misspelled dry-run flags', t => {
  const { run, vault } = fresh(t);
  run('setup --stdin --dryrun', setup, 1);
  run('restore --stdin', setup, 1);
  run('restore', setup, 1);
  assert.equal(existsSync(vault), false);
  run('setup --stdin', setup);
  const original = readNotes(vault);
  for (const cmd of ['capture --dryrun', 'sync --todai', 'pull --dry-run', 'push bogus', 'ingest --preview']) {
    run(cmd, { text: 'Never save' }, 1);
  }
  assert.deepEqual(readNotes(vault), original);
});

test('doctor and sync agree about blank Home and recover after re-running setup', t => {
  const { run, vault } = fresh(t);
  const initial = run('setup --stdin', setup);
  const day = initial.files.find(f => f.startsWith('Daily Notes/'));
  const week = initial.files.find(f => f.startsWith('Weekly Summaries/'));
  writeFileSync(join(vault, 'Home.md'), '  \n');
  writeFileSync(join(vault, day), '# My original note\n');
  assert.equal(run('doctor').home, false);
  assert.match(run('sync', undefined, 1), /Home.md/);
  run('setup --stdin', setup);
  assert.equal(run('doctor').home, true);
  const text = readFileSync(join(vault, day), 'utf8');
  assert.match(text, /^# My original note/);
  assert.ok(text.includes('[[' + week.slice(0, -3)));
  assert.deepEqual(run('sync').files, []);
  assert.deepEqual(run('lint').findings, []);
});

test('a real phrase containing sk- is allowed, a token is refused and never echoed', t => {
  const { run, vault } = fresh(t);
  run('setup --stdin', setup);
  const capture = { text: 'We chose a new task-prioritization strategy.', source: 'summary' };
  const preview = run('capture --dry-run', capture);
  assert.equal(preview.files.length, 2);
  assert.deepEqual(run('capture', capture), preview);
  assert.deepEqual(run('capture', capture).files, []);
  const before = readNotes(vault);
  const token = 'sk-' + 'example'.repeat(4);
  const error = run('capture', { text: 'Copy this ' + token }, 1);
  assert.match(error, /credential/);
  assert.ok(!error.includes(token));
  assert.deepEqual(readNotes(vault), before);
});

test('discovery lists registered folders once and never selects a vault on its own', t => {
  const { home, run, vault, settings } = fresh(t);
  const base = process.platform === 'darwin' ? 'Library/Application Support' :
    process.platform === 'win32' ? 'AppData/Roaming' : '.config';
  const registry = join(home, base, 'obsidian', 'obsidian.json');
  assert.deepEqual(run('vaults'), []);
  mkdirSync(dirname(registry), { recursive: true });
  mkdirSync(vault);
  const other = join(home, 'Other notes');
  mkdirSync(other);
  writeFileSync(registry, JSON.stringify({ vaults: {
    old: { path: other, ts: 10 }, current: { path: vault, open: true, ts: 5 },
    duplicate: { path: vault }, stale: { path: join(home, 'Missing') },
    file: { path: registry }, invalid: null,
  } }));
  assert.deepEqual(run('vaults'), [vault, other]);
  writeFileSync(registry, '{ "vaults": private-phrase }');
  const error = run('vaults', undefined, 1);
  assert.match(error, /registry/);
  assert.ok(!error.includes('private-phrase'));
  assert.ok(!existsSync(settings));
});
