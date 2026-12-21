import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  appendFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  realpathSync, renameSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const starter = fileURLToPath(new URL('..', import.meta.url));
const read = file => readFileSync(file, 'utf8');
const example = JSON.parse(read(join(starter, 'setup.example.json')));

function sandbox(t) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'second-brain-cli-')));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const vault = join(home, 'Second Brain');
  const config = join(home, '.config', 'second-brain', 'config.json');
  const env = {
    HOME: home, USERPROFILE: home, APPDATA: home, XDG_CONFIG_HOME: join(home, '.config'),
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TZ: 'UTC',
    GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_ALLOW_PROTOCOL: '',
  };
  function cli(command, data, status = 0) {
    const result = spawnSync(process.execPath, ['src/cli.js', ...command.split(' ')], {
      env, cwd: starter, encoding: 'utf8', input: JSON.stringify(data), timeout: 15_000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, status, command + ' ' + result.stderr + result.stdout);
    if (status === 1) {
      assert.equal(result.stdout, '');
      return result.stderr;
    }
    return JSON.parse(result.stdout);
  }
  return { home, vault, config, env, cli, note: file => read(join(vault, file)) };
}

function repository({ home, env }) {
  const project = { name: 'Garden', area: 'Work', path: join(home, 'Test repo'), email: 'me@example.test' };
  mkdirSync(project.path);
  const git = (...args) => execFileSync('git', args, {
    cwd: project.path,
    env: {
      ...env, GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: project.email,
      GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: project.email,
    },
  });
  git('init', '-q');
  const commit = subject => git('commit', '-q', '--allow-empty', '-m', subject, '-m', 'Private commit body');
  return { project, commit };
}

test('setup and sync preserve existing notes and are repeatable with both tools, a role and coach', t => {
  const box = sandbox(t);
  const { home, vault, config, cli, note } = box;
  const { project, commit } = repository(box);
  commit('Document the garden');
  writeFileSync(join(project.path, 'personal.txt'), 'Private draft');
  const role = { name: 'Editor', purpose: 'Check prose', style: 'Direct', output: 'Revision suggestions' };
  const input = { ...example, tools: ['codex', 'claude'], coach: true, roles: [role], projects: [project] };
  assert.equal(cli('setup --stdin --dry-run', input).newVault, true);
  assert.ok(!existsSync(vault) && !existsSync(config));

  mkdirSync(vault);
  const original = '# My home\r\n\r\nKeep my text.\r\n';
  writeFileSync(join(vault, 'Home.md'), original);
  const first = cli('setup --stdin', input);
  assert.equal(first.skills.length, 4);
  for (const tool of ['.agents', '.claude']) {
    for (const skill of ['obsidian-sync', 'coach']) {
      assert.equal(read(join(home, tool, 'skills', skill, 'SKILL.md')), read(join(starter, 'skills', skill, 'SKILL.md')));
    }
  }
  assert.equal(JSON.parse(read(config)).vault, vault);
  assert.ok(note('Home.md').startsWith(original));
  const profile = note('Agents/Editor.md');
  for (const value of [role.purpose, role.style, role.output]) assert.ok(profile.includes(value));
  for (const name of ['Profile', 'Next actions', 'Reviews']) assert.ok(note('Coach/' + name + '.md'));
  const again = cli('setup --stdin', input);
  assert.deepEqual(again.files, []);
  assert.deepEqual(again.skills, []);
  const doctor = cli('doctor');
  assert.equal(doctor.coach, true);
  assert.deepEqual(doctor.roles, ['Editor']);
  assert.deepEqual(doctor.missingSkills, []);

  const memory = 'Work/Dev/Garden/Project Memory.md';
  const preview = cli('sync --dry-run');
  assert.ok(!existsSync(join(vault, memory)));
  const synced = cli('sync');
  assert.deepEqual(synced, preview);
  assert.deepEqual(synced.projects, [{ name: 'Garden', commits: 1, dirty: true }]);
  const daily = synced.files.find(file => file.startsWith('Daily Notes/'));
  const weekly = synced.files.find(file => file.startsWith('Weekly Summaries/'));
  assert.ok(daily && weekly);
  for (const file of [memory, daily, weekly]) {
    assert.match(note(file), /Document the garden/);
    assert.doesNotMatch(note(file), /Private commit body|Private draft|personal\.txt/);
  }
  appendFileSync(join(vault, memory), '\nHandwritten update\n');
  const before = note(memory);
  assert.deepEqual(cli('sync --today').files, []);
  assert.equal(note(memory), before);
  assert.deepEqual(cli('lint').findings, []);
  const coach = note('Coach/Profile.md');
  cli('setup --stdin --reconfigure', { ...example, tools: [] });
  assert.equal(cli('doctor').coach, false);
  assert.deepEqual(cli('sync').projects, []);
  assert.equal(note('Coach/Profile.md'), coach);
  assert.equal(note(memory), before);
  appendFileSync(join(vault, 'Home.md'), '\n[[Absent]]\n');
  assert.equal(cli('lint', undefined, 2).findings[0].kind, 'broken-link');
  assert.ok(note('Home.md').endsWith('[[Absent]]\n'));
});

test('the example leaves coach, optional sources and projects off and protects settings', t => {
  const { cli, home, vault, config } = sandbox(t);
  cli('setup --stdin', example);
  const before = read(config);
  assert.equal(cli('doctor').coach, false);
  assert.ok(!existsSync(join(vault, 'Coach')));
  assert.ok(!existsSync(join(home, '.agents', 'skills', 'coach')));
  assert.ok(!existsSync(join(home, '.claude')));
  assert.deepEqual(cli('sync').projects, []);
  assert.match(cli('capture', { source: 'gmail', text: 'Mail' }, 1), /not enabled/i);
  assert.match(cli('setup --stdin', { ...example, coach: true }, 1), /reconfigure/);
  assert.equal(read(config), before);
});

test('a conflicting skill stops setup before any other tool or vault writes', t => {
  const { cli, home, vault, config } = sandbox(t);
  const existing = join(home, '.claude', 'skills', 'obsidian-sync');
  mkdirSync(existing, { recursive: true });
  writeFileSync(join(existing, 'SKILL.md'), 'Custom instructions');
  assert.match(cli('setup --stdin', { ...example, tools: ['codex', 'claude'] }, 1), /existing skill/i);
  assert.equal(read(join(existing, 'SKILL.md')), 'Custom instructions');
  assert.ok(!existsSync(join(home, '.agents')));
  assert.ok(!existsSync(config) && !existsSync(vault));
});

test('rejects synthetic credentials before writing settings, captures or commit subjects', t => {
  const box = sandbox(t);
  const { cli, config, vault, note } = box;
  const { project, commit } = repository(box);
  const synthetic = 'ghp_' + 'invalid'.repeat(3);
  const reject = (command, data) => {
    const error = cli(command, data, 1);
    assert.match(error, /credential/i);
    assert.ok(!error.includes(synthetic));
  };
  reject('setup --stdin', { ...example, focus: synthetic });
  assert.ok(!existsSync(config) && !existsSync(vault));
  const { files } = cli('setup --stdin', { ...example, tools: [], projects: [project] });
  const before = files.map(note);
  reject('capture', { text: synthetic });
  commit('Accidental ' + synthetic);
  reject('sync');
  assert.deepEqual(files.map(note), before);
  assert.ok(!existsSync(join(vault, 'Work')));
});

test('blocks unsafe vault locations, traversal in names and linked note directories', t => {
  const { cli, home, vault, config } = sandbox(t);
  const input = { ...example, tools: [] };
  assert.match(cli('setup --stdin', {}, 1), /vault folder/);
  for (const path of [home, 'relative', '~/.config/second-brain', '~/.agents/skills', '~/.claude/skills/coach']) {
    cli('setup --stdin', { ...input, vault: path }, 1);
  }
  cli('setup --stdin', { ...input, roles: [{ name: '../Outside', purpose: 'a', style: 'b', output: 'c' }] }, 1);
  assert.ok(!existsSync(vault));
  const outside = join(home, 'Outside');
  mkdirSync(outside);
  mkdirSync(vault);
  symlinkSync(outside, join(vault, 'Wiki'), 'junction');
  assert.match(cli('setup --stdin', input, 1), /linked|unsafe/i);
  assert.deepEqual(readdirSync(outside), []);
  assert.deepEqual(readdirSync(vault), ['Wiki']);
  assert.ok(!existsSync(config));
});

test('rejects a GitHub destination or include path supplied as a nested array', t => {
  const { cli, vault, config } = sandbox(t);
  const input = { ...example, remote: 'github', github: 'reader/notes', include: ['Home.md'] };
  cli('setup --stdin', { ...input, github: [input.github] }, 1);
  cli('setup --stdin', { ...input, include: [input.include] }, 1);
  assert.ok(!existsSync(vault) && !existsSync(config));
});

test('omitted tools install nothing and invalid capture input never triggers a sync', t => {
  const box = sandbox(t);
  const { cli, home, vault } = box;
  const { project, commit } = repository(box);
  cli('setup --stdin', { vault, projects: [project] });
  commit('Should stay out of vault');
  for (const invalid of [null, false, 0, '', [], {}]) cli('capture', invalid, 1);
  assert.ok(!existsSync(join(home, '.agents')) && !existsSync(join(home, '.claude')));
  assert.ok(!existsSync(join(vault, 'Work')));
});

// Expose a terminal-like stdin, then answer one real readline prompt at a time.
async function wizard(env, answers) {
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    Object.defineProperty(process.stdin, 'isTTY', { value: true });
    process.argv.push('src/cli.js', 'setup');
    await import('./src/cli.js');
  `], { cwd: starter, env, timeout: 5_000 });
  let output = '';
  child.stderr.on('data', chunk => { output += chunk; });
  child.stdout.on('data', chunk => {
    output += chunk;
    if (!output.endsWith(' ')) return;
    if (answers.length) child.stdin.write(answers.shift() + '\n');
    else child.stdin.end();
  });
  const [code] = await once(child, 'close');
  assert.equal(code, 0, output);
  assert.deepEqual(answers, []);
  return output;
}

test('wizard retries mistakes, accepts both tools and normalizes named choices', async t => {
  const box = sandbox(t);
  const { project } = repository(box);
  await wizard(box.env, [
    'relative', '', 'unknown', 'Both', 'English', '', 'Local',
    'Yes', project.name, 'personal', '~/absent', project.path, 'typo', project.email,
    'No', 'Slack, Gmail', 'No', 'No', 'Yes',
  ]);
  const settings = JSON.parse(read(box.config));
  assert.deepEqual(settings.tools, ['codex', 'claude']);
  assert.deepEqual(settings.sources, ['slack', 'gmail']);
  assert.deepEqual(settings.projects, [{ ...project, area: 'Personal' }]);
  assert.equal(settings.vault, box.vault);
});

test('leaving the wizard before confirmation writes nothing', async t => {
  const { home, env } = sandbox(t);
  assert.match(await wizard(env, ['', 'both']), /Cancelled/);
  assert.deepEqual(readdirSync(home), []);
});

test('project registration needs a repository but a disconnected project does not block capture', t => {
  const box = sandbox(t);
  const { project } = repository(box);
  const input = { ...example, projects: [project] };
  const moved = join(box.home, 'Moved');
  renameSync(project.path, moved);
  assert.match(box.cli('setup --stdin', input, 1), /Git project root/);
  assert.ok(!existsSync(box.vault));
  renameSync(moved, project.path);
  box.cli('setup --stdin', input);
  renameSync(project.path, moved);
  assert.equal(box.cli('capture', { text: 'Remember this' }).files.length, 1);
});

test('protects linked skill parents and files even when the contents match', t => {
  const { cli, home, vault } = sandbox(t);
  const target = join(home, 'Elsewhere');
  mkdirSync(target);
  symlinkSync(target, join(home, '.claude'), 'junction');
  assert.match(cli('setup --stdin', { ...example, tools: ['codex', 'claude'] }, 1), /real directory/);
  assert.deepEqual(readdirSync(target), []);
  assert.ok(!existsSync(vault) && !existsSync(join(home, '.agents')));
  const input = { ...example, tools: ['codex'] };
  const [skill] = cli('setup --stdin', input).skills;
  linkSync(skill, join(home, 'Linked.md'));
  assert.match(cli('setup --stdin', input, 1), /existing skill/i);
});

test('allows a linked .config folder but keeps settings outside the vault and private on parse errors', t => {
  const { home, config, cli, vault } = sandbox(t);
  const target = join(home, 'Settings');
  mkdirSync(target);
  symlinkSync(target, join(home, '.config'), 'junction');
  assert.match(cli('setup --stdin', { ...example, vault: target }, 1), /dedicated vault/);
  cli('setup --stdin', example);
  assert.equal(JSON.parse(read(config)).vault, vault);
  const malformed = '{ "focus": private-phrase }';
  writeFileSync(config, malformed);
  const error = cli('setup --stdin --reconfigure', example, 1);
  assert.match(error, /Invalid settings JSON/);
  assert.ok(!error.includes('private-phrase'));
  assert.equal(read(config), malformed);
});

test('rejects redirected settings before creating notes or skills', t => {
  const { home, cli, vault } = sandbox(t);
  const target = join(home, 'Elsewhere');
  mkdirSync(target);
  mkdirSync(join(home, '.config'));
  symlinkSync(target, join(home, '.config', 'second-brain'), 'junction');
  assert.match(cli('setup --stdin', { ...example, tools: ['codex'] }, 1), /real directory/);
  assert.deepEqual(readdirSync(target), []);
  assert.ok(!existsSync(vault) && !existsSync(join(home, '.agents')));
});
