import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync,
  symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { remote } from '../src/github.js';

function fixture(t) {
  const base = mkdtempSync(join(tmpdir(), 'snapshots-'));
  const env = { ...process.env };
  t.after(() => {
    for (const k of Object.keys(process.env)) if (!(k in env)) delete process.env[k];
    Object.assign(process.env, env);
    rmSync(base, { recursive: true, force: true });
  });
  for (const key of Object.keys(process.env)) if (key.startsWith('GIT_')) delete process.env[key];
  const folder = name => {
    const path = join(base, name);
    mkdirSync(path);
    return path;
  };
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const repo = folder('notes.git');
  const vault = folder('vault');
  const config = { vault, github: 'tester/notes', include: ['Home.md', 'Daily Notes/'], remote: 'github' };
  const metadata = { id: 8, owner: { id: 7 }, full_name: config.github, private: true, visibility: 'private' };
  Object.assign(process.env, {
    HOME: base, XDG_CONFIG_HOME: base, GIT_CONFIG_NOSYSTEM: '1', PATH: base + ':' + env.PATH,
    REAL_GIT: realGit, TEST_REPO: repo, TEST_METADATA: JSON.stringify(metadata),
  });
  // The only allowed transport is local, even if the URL rewrite fails.
  writeFileSync(join(base, 'git'), `#!/bin/sh
export GIT_ALLOW_PROTOCOL=file
exec "$REAL_GIT" -c "url.$TEST_REPO.insteadOf=https://github.com/tester/notes.git" "$@"
`, { mode: 0o700 });
  writeFileSync(join(base, 'gh'), `#!/bin/sh
case "$*" in
  "api --hostname github.com user") echo '{"id":7}' ;;
  "api --hostname github.com repos/tester/notes") printf '%s\\n' "$TEST_METADATA" ;;
  *) exit 2 ;;
esac
`, { mode: 0o700 });
  const git = (...args) => execFileSync(realGit, args, { cwd: repo, encoding: 'utf8' });
  git('init', '--bare', '--quiet', '--initial-branch=main');
  const push = () => remote(config, 'push', remote(config, 'preview').approval);
  const editRemote = edit => {
    const dir = mkdtempSync(join(base, 'other-'));
    const run = (...args) => execFileSync(realGit, ['-c', 'user.name=Other', '-c', 'user.email=other@example.test',
      ...args], { cwd: dir, stdio: 'pipe' });
    run('clone', '-q', repo, '.');
    edit(dir);
    run('add', '-A');
    run('commit', '-qm', 'Edit');
    run('push', '-q', 'origin', 'main');
  };
  return { vault, config, metadata, git, push, folder, editRemote };
}

test('preview binds exact bytes and destination, push verifies main, restore round-trips allowed notes', t => {
  const { vault, config, git, folder, metadata } = fixture(t);
  const file = 'Daily Notes/☀ today.md';
  mkdirSync(join(vault, 'Daily Notes'));
  writeFileSync(join(vault, file), '🌻\r\n');
  writeFileSync(join(vault, 'Home.md'), 'hello');
  writeFileSync(join(vault, 'Private.md'), Buffer.from([0xff])); // Unselected notes should never be decoded.
  writeFileSync(join(vault, 'Daily Notes/.private.md'), 'hidden');
  writeFileSync(join(vault, 'Daily Notes/photo.jpg'), 'data');
  symlinkSync(join(vault, 'Private.md'), join(vault, 'Daily Notes/link.md'));
  const first = remote(config, 'preview');
  assert.deepEqual(first.files, [file, 'Home.md']);
  assert.equal(first.head, null);
  assert.equal(JSON.stringify(first).includes('hello'), false);
  assert.equal(git('branch'), '');
  assert.throws(() => remote(config, 'push'), /approve/);
  process.env.TEST_METADATA = JSON.stringify({ ...metadata, id: 9 });
  assert.throws(() => remote(config, 'push', first.approval), /approve/);
  process.env.TEST_METADATA = JSON.stringify(metadata);
  writeFileSync(join(vault, 'Home.md'), 'changed');
  assert.throws(() => remote(config, 'push', first.approval), /approve/);
  const result = remote(config, 'push', remote(config, 'preview').approval);
  assert.equal(result.head, git('rev-parse', 'main').trim());
  assert.deepEqual(git('ls-tree', '-rz', '--name-only', 'main').split('\0'), ['.second-brain', file, 'Home.md', '']);
  assert.equal(existsSync(join(vault, '.git')), false);
  assert.deepEqual(remote(config, 'preview').files, []);
  const both = { ...config, remote: 'both', vault: folder('fresh') };
  assert.throws(() => remote(both, 'pull'), /Obsidian/);
  assert.deepEqual(remote(both, 'restore').files, first.files);
  assert.equal(readFileSync(join(both.vault, file), 'utf8'), '🌻\r\n');
  assert.equal(readFileSync(join(both.vault, 'Home.md'), 'utf8'), 'changed');
  assert.throws(() => remote(both, 'restore'), /empty folder/);
  writeFileSync(join(both.vault, 'Home.md'), 'ch');
  const plan = remote(both, 'preview');
  assert.deepEqual(plan.replacements, ['Home.md']);
  assert.match(plan.approval, /^replace-/);
  remote(both, 'push', plan.approval);
  assert.equal(git('show', 'main:Home.md'), 'ch');
  assert.equal(git('show', 'main~1:Home.md'), 'changed');
});

test('pull preflights conflicts before any write, applies suffixes and keeps local-only work', t => {
  const { config, vault, push, git, editRemote } = fixture(t);
  const home = join(vault, 'Home.md');
  const daily = join(vault, 'Daily Notes/a.md');
  writeFileSync(home, 'begin');
  push();
  writeFileSync(home, 'begin local');
  const stale = remote(config, 'preview');
  editRemote(dir => {
    mkdirSync(join(dir, 'Daily Notes'));
    writeFileSync(join(dir, 'Daily Notes/a.md'), 'new');
    writeFileSync(join(dir, 'Home.md'), 'begin remote');
  });
  assert.throws(() => remote(config, 'push', stale.approval), /approve/);
  assert.throws(() => remote(config, 'pull'), /Divergent/);
  assert.equal(existsSync(daily), false);
  assert.equal(readFileSync(home, 'utf8'), 'begin local');
  writeFileSync(home, 'begin');
  assert.throws(() => remote(config, 'preview'), /Pull first/);
  assert.deepEqual(remote(config, 'pull').files, ['Daily Notes/a.md', 'Home.md']);
  assert.equal(readFileSync(home, 'utf8'), 'begin remote');
  writeFileSync(home, 'begin remote local');
  assert.deepEqual(remote(config, 'pull').files, []);
  rmSync(daily);
  assert.deepEqual(push().files, ['Home.md']);
  assert.equal(git('show', 'main:Daily Notes/a.md'), 'new');
  assert.equal(git('show', 'main:Home.md'), 'begin remote local');
});

test('rejects public, foreign and non-dedicated repositories and potential credentials', t => {
  const { config, metadata, vault, git, editRemote } = fixture(t);
  for (const changes of [{ visibility: 'public' }, { owner: { id: 9 } }, { fork: true }]) {
    process.env.TEST_METADATA = JSON.stringify({ ...metadata, ...changes });
    assert.throws(() => remote(config, 'preview'), /dedicated private/);
  }
  process.env.TEST_METADATA = JSON.stringify(metadata);
  writeFileSync(join(vault, 'Home.md'), 'password=abcdef');
  assert.throws(() => remote(config, 'preview'), /credential/);
  assert.throws(() => remote(config, 'pull'), /No snapshot/);
  editRemote(dir => writeFileSync(join(dir, 'Home.md'), 'other'));
  assert.throws(() => remote(config, 'preview'), /marker/);
  editRemote(dir => writeFileSync(join(dir, 'foreign.txt'), 'unrelated'));
  assert.throws(() => remote(config, 'preview'), /outside/);
  git('branch', 'unrelated', 'main');
  assert.throws(() => remote(config, 'preview'), /only the main/);
});

test('remote links and hidden files cannot enter a fresh vault', t => {
  const { config, vault, push, editRemote, folder } = fixture(t);
  writeFileSync(join(vault, 'Home.md'), 'safe');
  push();
  const fresh = { ...config, vault: folder('target') };
  editRemote(dir => {
    mkdirSync(join(dir, 'Daily Notes'));
    symlinkSync('../Home.md', join(dir, 'Daily Notes/link.md'));
  });
  assert.throws(() => remote(fresh, 'restore'), /file type/);
  editRemote(dir => {
    rmSync(join(dir, 'Daily Notes/link.md'));
    writeFileSync(join(dir, 'Daily Notes/.private.md'), 'hidden');
  });
  assert.throws(() => remote(fresh, 'restore'), /Unsafe note/);
  assert.deepEqual(readdirSync(fresh.vault), []);
});

test('a renamed replacement cannot alias another snapshot path on a second device', t => {
  const { vault, config, push } = fixture(t);
  mkdirSync(join(vault, 'Daily Notes'));
  const original = join(vault, 'Daily Notes/Today.md');
  writeFileSync(original, 'first');
  push();
  rmSync(original);
  writeFileSync(join(vault, 'Daily Notes/today.md'), 'second');
  assert.throws(() => remote(config, 'preview'), /Conflicting snapshot paths/);
});

test('preview reaches nested selections without listing unrelated directories', t => {
  const { config, vault } = fixture(t);
  config.include = ['Wiki/Index.md', 'Notes/Shared/'];
  mkdirSync(join(vault, 'Wiki'));
  mkdirSync(join(vault, 'Notes/Shared/Today'), { recursive: true });
  writeFileSync(join(vault, 'Wiki/Index.md'), 'index');
  writeFileSync(join(vault, 'Notes/Shared/Today/Update.md'), 'update');
  const blocked = ['Wiki/Private', 'Notes/Shared work', 'Unrelated'].map(path => join(vault, path));
  for (const path of blocked) mkdirSync(path, { mode: 0 });
  try {
    assert.deepEqual(remote(config, 'preview').files, ['Notes/Shared/Today/Update.md', 'Wiki/Index.md']);
  } finally {
    for (const path of blocked) chmodSync(path, 0o700);
  }
});

function desktop(folder, name) {
  const home = realpathSync(folder(name));
  const entry = fileURLToPath(new URL('../src/cli.js', import.meta.url));
  const env = { ...process.env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: join(home, '.config'), TZ: 'UTC' };
  const cli = (command, input, expected = 0) => {
    const result = spawnSync(process.execPath, [entry, ...command.split(' ')], {
      cwd: home, env, input: JSON.stringify(input), encoding: 'utf8', timeout: 30_000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, expected, command + ' ' + result.stderr);
    return expected ? result.stderr : JSON.parse(result.stdout);
  };
  const note = path => readFileSync(join(home, 'Notes', path), 'utf8');
  return { cli, home, note };
}

test('CLI syncs captures between two homes, detects conflicts and honors mode changes', t => {
  const { folder, config, git } = fixture(t);
  const a = desktop(folder, 'first desktop');
  const b = desktop(folder, 'second desktop');
  const settings = { ...config, vault: '~/Notes', include: ['Daily Notes/', 'Wiki/Index.md'] };
  assert.match(a.cli('preview', undefined, 1), /setup/);
  assert.match(b.cli('restore', undefined, 1), /--stdin/);
  assert.match(b.cli('restore --stdin', { vault: '~/Notes', remote: 'local' }, 1), /GitHub/);
  assert.equal(existsSync(join(b.home, 'Notes')), false);
  assert.equal(a.cli('setup --stdin', settings).remote, 'github');
  const [daily] = a.cli('capture', { text: 'Message from first desktop' }).files;
  const first = a.cli('preview');
  assert.deepEqual(first.files, [daily, 'Wiki/Index.md']);
  assert.match(a.cli('push', undefined, 1), /preview/);
  assert.equal(git('branch'), '');
  assert.equal(a.cli('push ' + first.approval).head, git('rev-parse', 'main').trim());

  assert.deepEqual(b.cli('restore --stdin', settings).files, first.files);
  assert.equal(b.note(daily), a.note(daily));
  assert.equal(existsSync(join(b.home, 'Notes/Home.md')), false);
  assert.match(b.cli('doctor', undefined, 1), /setup/);
  b.cli('setup --stdin', settings);
  assert.deepEqual(b.cli('preview').files, []);
  b.cli('capture', { text: 'Reply from second desktop' });
  b.cli('push ' + b.cli('preview').approval);
  assert.deepEqual(a.cli('pull').files, [daily]);
  assert.equal(a.note(daily), b.note(daily));
  assert.match(a.note(daily), /Reply from second desktop/);
  assert.deepEqual(a.cli('pull').files, []);

  a.cli('capture', { text: 'New remote entry' });
  b.cli('capture', { text: 'Independent local entry' });
  const local = b.note(daily);
  a.cli('push ' + a.cli('preview').approval);
  assert.match(b.cli('pull', undefined, 1), /Divergent/);
  assert.equal(b.note(daily), local);
  assert.deepEqual(b.cli('preview').replacements, [daily]);

  const both = { ...settings, remote: 'both' };
  assert.match(b.cli('setup --stdin', both, 1), /reconfigure/);
  b.cli('setup --stdin --reconfigure', both);
  assert.match(b.cli('pull', undefined, 1), /Obsidian/);
  b.cli('restore --stdin', { ...both, vault: '~/Recovery' });
  assert.equal(readFileSync(join(b.home, 'Recovery', daily), 'utf8'), a.note(daily));
  assert.equal(b.cli('doctor').vault, join(b.home, 'Notes'));
  b.cli('setup --stdin --reconfigure', { vault: '~/Notes', remote: 'obsidian' });
  assert.match(b.cli('preview', undefined, 1), /GitHub/);
  assert.equal(b.note(daily), local);
});
