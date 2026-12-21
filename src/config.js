import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, isAbsolute, relative } from 'node:path';
import { existsSync, readFileSync, realpathSync, mkdirSync, renameSync, writeFileSync, lstatSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { randomUUID } from 'node:crypto';
import { checkSecrets, label, line } from './vault.js';

export const starter = fileURLToPath(new URL('..', import.meta.url));
export const configFile = join(homedir(), '.config', 'second-brain', 'config.json');
export const sources = ['slack', 'gmail', 'calendar', 'whatsapp', 'meetings', 'sessions', 'x'];
const defaults = JSON.parse(readFileSync(join(starter, 'setup.example.json'), 'utf8'));
const nested = (a, b) => {
  const rel = relative(a, b);
  return !isAbsolute(rel) && !/^\.\.(?:[\\/]|$)/.test(rel);
};
function absolute(input) {
  const p = line(input, 1024);
  if (p.startsWith('~/')) return resolve(homedir(), p.slice(2));
  if (!isAbsolute(p)) throw new Error('Use an absolute path or ~/...');
  return resolve(p);
}
function physical(path) {
  if (existsSync(path)) return realpathSync(path);
  if (dirname(path) === path) throw new Error('Unavailable path root.');
  return resolve(physical(dirname(path)), relative(dirname(path), path));
}
function keys(object, valid) {
  if (!object || typeof object !== 'object' || Array.isArray(object) ||
      Object.keys(object).some(k => !valid.includes(k))) throw new Error('Check settings against setup.example.json');
}
export function validate(input) {
  keys(input, Object.keys(defaults));
  const c = { ...defaults, ...input, vault: physical(absolute(input.vault)) };
  const home = realpathSync(homedir());
  if (nested(c.vault, home) || nested(c.vault, starter) || nested(starter, c.vault) ||
      nested(c.vault, configFile) || nested(dirname(configFile), c.vault)) {
    throw new Error('Choose a dedicated vault folder separate from the starter, home and config folders.');
  }
  c.language = line(c.language, 64);
  if (c.focus !== '') c.focus = line(c.focus, 500);
  for (const key of ['tools', 'sources', 'roles', 'projects', 'include']) {
    if (!Array.isArray(c[key])) throw new Error(key + ' must be an array');
  }
  if (typeof c.coach !== 'boolean' || c.tools.some(t => !['codex', 'claude'].includes(t)) ||
      c.sources.some(s => !sources.includes(s)) || !['local', 'github', 'obsidian', 'both'].includes(c.remote)) {
    throw new Error('Check tools, sources, coach or remote in the setup guide.');
  }
  if (['github', 'both'].includes(c.remote)) {
    if (!/^[a-z\d][a-z\d-]*\/[a-z\d][a-z\d._-]*$/i.test(c.github) || !c.include.length) {
      throw new Error('Choose a personal private owner/repository and explicit Markdown paths.');
    }
    for (const entry of c.include) {
      if (!/^(?!\/)(?!.*(?:^|\/)\.)(?!.*\/\/)[^\\:\x00-\x1f]+(?:\.md|\/)$/.test(entry)) {
        throw new Error('Specify each note as a .md file or a folder with a trailing slash.');
      }
    }
  } else if (c.github || c.include.length) throw new Error('Clear github and include for this mode.');
  const seen = new Set();
  function unique(name) {
    const key = name.normalize().toLowerCase();
    if (seen.has(key)) throw new Error('Duplicate name ' + name);
    seen.add(key);
  }
  c.projects = c.projects.map(p => {
    keys(p, ['area', 'name', 'path', 'email']);
    const path = absolute(p.path);
    const name = label(p.name);
    if (!['Work', 'Personal'].includes(p.area) || !line(p.email).includes('@') ||
        nested(physical(path), c.vault) || nested(c.vault, physical(path))) throw new Error('Check project details for ' + name);
    unique(p.area + '/' + name);
    return { name, area: p.area, path, email: p.email.trim() };
  });
  c.roles = c.roles.map(r => {
    keys(r, ['name', 'purpose', 'style', 'output']);
    const name = label(r.name);
    unique(name);
    return { name, purpose: line(r.purpose, 500), style: line(r.style), output: line(r.output) };
  });
  checkSecrets(JSON.stringify(c), 'settings');
  return c;
}

export function load() {
  if (!existsSync(configFile)) throw new Error('Run node src/cli.js setup first.');
  const raw = JSON.parse(readFileSync(configFile, 'utf8'));
  const c = validate(raw);
  if (c.vault !== raw.vault || !existsSync(c.vault)) throw new Error('Configured vault moved or missing. Verify the folder before setup.');
  return c;
}

export function saveConfig(config) {
  mkdirSync(dirname(configFile), { recursive: true, mode: 0o700 });
  const tmp = configFile + '.' + randomUUID();
  writeFileSync(tmp, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  renameSync(tmp, configFile);
}

export function vaults() {
  const base = process.platform === 'darwin' ? join(homedir(), 'Library', 'Application Support') :
    process.platform === 'win32' ? process.env.APPDATA : process.env.XDG_CONFIG_HOME || join(homedir(), '.config');
  const registry = join(base, 'obsidian', 'obsidian.json');
  if (!existsSync(registry)) return [];
  return Object.values(JSON.parse(readFileSync(registry, 'utf8')).vaults || {})
    .filter(v => v.path && existsSync(v.path)).sort((a, b) => Number(!!b.open) - Number(!!a.open) || b.ts - a.ts)
    .map(v => v.path);
}

export function install(c, dry = false) {
  const files = [];
  for (const tool of new Set(c.tools)) {
    const base = join(homedir(), tool === 'codex' ? '.agents' : '.claude', 'skills');
    for (const skill of ['obsidian-sync', ...(c.coach ? ['coach'] : [])]) {
      const dir = join(base, skill);
      const marker = join(dir, 'starter-path.txt');
      const target = join(dir, 'SKILL.md');
      const body = readFileSync(join(starter, 'skills', skill, 'SKILL.md'), 'utf8');
      if (lstatSync(dir, { throwIfNoEntry: false })) {
        if (lstatSync(dir).isDirectory() && existsSync(marker) && existsSync(target) &&
            readFileSync(marker, 'utf8').trim() === starter.trim() && readFileSync(target, 'utf8') === body) continue;
        throw new Error('Existing skill left untouched at ' + dir + '. Choose tools [] to use this checkout directly.');
      }
      files.push({ dir, marker, target, body });
    }
  }
  if (!dry) for (const { dir, marker, target, body } of files) {
    mkdirSync(dirname(dir), { recursive: true });
    mkdirSync(dir);
    writeFileSync(marker, starter + '\n', { flag: 'wx' });
    writeFileSync(target, body, { flag: 'wx' });
  }
  return files.map(f => f.target);
}

export async function interview() {
  if (!process.stdin.isTTY) throw new Error('Use setup --stdin for a JSON configuration.');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const ask = async (prompt, fallback = '') =>
    (await rl.question(prompt + (fallback ? ' [' + fallback + ']' : '') + ' ')).trim() || fallback;
  const list = async prompt => (await ask(prompt)).split(',').map(v => v.trim()).filter(Boolean);
  const yes = async prompt => /^y(es)?$/i.test(await ask(prompt + ' (y/N)'));
  try {
    console.log('Second Brain · local setup. Connect an existing remote to its own fresh folder first.');
    const c = { ...defaults, projects: [], roles: [] };
    c.vault = await ask('New or confirmed local vault path?', defaults.vault);
    c.tools = await list('Install skills for codex, claude or both separated by commas? Enter skips installation.');
    c.language = await ask('Preferred language for the agent?', defaults.language);
    c.focus = await ask('What do you want to remember? Optional.');
    c.remote = await ask('Sync mode? local / obsidian / github / both', 'local');
    if (['both', 'github'].includes(c.remote)) {
      c.github = await ask('Separate private GitHub vault (owner/repository)?');
      c.include = await list('Markdown to include? e.g. Home.md,Daily Notes/,Weekly Summaries/');
    }
    while (await yes('Track a local Git project?')) {
      c.projects.push({ name: await ask('Display name?'), area: await ask('Work or Personal?', 'Work'),
        path: await ask('Repository root path?'), email: await ask('Exact commit author email?') });
    }
    c.sources = await list('Optional agent sources (' + sources.join(', ') + ')? Enter skips.');
    while (await yes('Create a custom role note?')) {
      c.roles.push({ name: await ask('Role name?'), purpose: await ask('What should it help you do?'),
        style: await ask('How should it respond?'), output: await ask('What should it produce?') });
    }
    c.coach = await yes('Enable optional coach?');
    const config = validate(c);
    console.log(config);
    if (!await yes('Save settings, install selected skills and create missing notes?')) return;
    return config;
  } finally { rl.close(); }
}
