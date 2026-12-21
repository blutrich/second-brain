import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { scanProjects } from '../src/activity.js';

const email = 'me+git@example.test';

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'activity-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = { ...process.env };
  t.after(() => {
    for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key];
    Object.assign(process.env, env);
  });
  for (const key of Object.keys(process.env)) if (key.startsWith('GIT_')) delete process.env[key];
  Object.assign(process.env, {
    HOME: home, XDG_CONFIG_HOME: home, GIT_CONFIG_NOSYSTEM: '1', TZ: 'America/New_York',
    GIT_COMMITTER_NAME: 'Tester', GIT_COMMITTER_EMAIL: 'committer@example.test',
    GIT_AUTHOR_NAME: 'Tester', GIT_AUTHOR_EMAIL: email,
  });
  const path = join(home, 'project $(echo hello)');
  mkdirSync(path);
  const git = (...args) => execFileSync('git', args, { cwd: path, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  const project = { name: 'Example', path, area: 'Personal', email };
  function commit(time, subject, author = email) {
    process.env.GIT_AUTHOR_EMAIL = author;
    process.env.GIT_AUTHOR_DATE = '2020-01-01T00:00:00Z';
    process.env.GIT_COMMITTER_DATE = time;
    git('commit', '-q', '--allow-empty', '-m', subject, '-m', 'Private body');
    return git('rev-parse', 'HEAD');
  }
  return { project, git, commit };
}

test('filters exact authors across branches using local calendar days and commit times', (t) => {
  const { project, git, commit } = fixture(t);
  commit('2024-03-10T04:59:59Z', 'Before the window');
  const first = commit('2024-03-10T05:00:00Z', 'Midnight', email.toUpperCase());
  git('switch', '-q', '-c', 'topic');
  const last = commit('2024-03-17T03:59:59Z', 'Fix | support\ttabs');
  git('switch', '-q', 'main');
  commit('2024-03-12T10:00:00Z', 'Different author', 'some' + email);
  commit('2024-03-13T10:00:00Z', 'Regex near match', 'meegit@example.test');
  const middle = commit('2024-03-14T10:00:00Z', 'Middle');
  commit('2024-03-17T04:00:00Z', 'After the window');

  const commits = [
    { date: '2024-03-10', hash: first, subject: 'Midnight' },
    { date: '2024-03-14', hash: middle, subject: 'Middle' },
    { date: '2024-03-16', hash: last, subject: 'Fix | support\ttabs' },
  ];
  assert.deepEqual(scanProjects([project], '2024-03-16'), [
    { name: 'Example', area: 'Personal', commits, dirty: false },
  ]);
  assert.deepEqual(scanProjects([project], '2024-03-16', 1)[0].commits, [commits[2]]);
});

test('handles empty repositories and reports untracked, staged and modified files as a boolean', (t) => {
  const { project, git, commit } = fixture(t);
  const scan = () => scanProjects([project], '2024-03-16')[0];
  assert.deepEqual(scan(), { name: 'Example', area: 'Personal', commits: [], dirty: false });
  const file = join(project.path, 'private.txt');
  writeFileSync(file, 'content');
  assert.equal(scan().dirty, true);
  git('add', 'private.txt');
  assert.equal(scan().dirty, true);
  commit('2024-03-14T10:00:00Z', 'Add file');
  assert.equal(scan().dirty, false);
  writeFileSync(file, 'modified content');
  assert.equal(scan().dirty, true);
});

test('rejects a nested or relative directory and out-of-range dates', (t) => {
  const { project } = fixture(t);
  const nested = join(project.path, 'nested');
  mkdirSync(nested);
  assert.throws(() => scanProjects([{ ...project, path: nested }], '2024-03-16'), /repository root/);
  assert.throws(() => scanProjects([{ ...project, path: '.' }], '2024-03-16'), /absolute/);
  for (const days of [0, 1.5, 8]) assert.throws(() => scanProjects([], '2024-03-16', days), RangeError);
  assert.throws(() => scanProjects([], '2024-02-31'), RangeError);
});
