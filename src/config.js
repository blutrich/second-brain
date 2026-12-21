import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, isAbsolute, relative } from 'node:path';
import { existsSync, readFileSync, realpathSync, mkdirSync, renameSync, writeFileSync, lstatSync, statSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { randomUUID } from 'node:crypto';
import { checkSecrets, label, line } from './vault.js';

export const starter = fileURLToPath(new URL('..', import.meta.url));
export const configFile = join(homedir(), '.config', 'second-brain', 'config.json');
export const sources = ['slack', 'gmail', 'calendar', 'whatsapp', 'meetings', 'sessions', 'x'];
const skillDirs = { codex: '.agents', claude: '.claude' };
const modes = ['local', 'github', 'obsidian', 'both'];
const defaults = JSON.parse(readFileSync(join(starter, 'setup.example.json'), 'utf8'));
const nested = (a, b) => {
  const rel = relative(a, b);
  return !isAbsolute(rel) && !/^\.\.(?:[\\/]|$)/.test(rel);
};
function absolute(input, name) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('Choose a ' + name + ' folder.');
  const p = line(input, 1024);
  if (p.startsWith('~/')) return resolve(homedir(), '.' + p.slice(1));
  if (!isAbsolute(p)) throw new Error('Use an absolute path or ~/... for the ' + name + ' folder.');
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
function vaultFolder(input) {
  const vault = physical(absolute(input, 'vault'));
  const home = realpathSync(homedir());
  const reserved = [starter, physical(dirname(configFile)), ...Object.values(skillDirs).map(dir => join(home, dir, 'skills'))];
  if (nested(vault, home) || reserved.some(dir => nested(vault, dir) || nested(dir, vault))) {
    throw new Error('Choose a dedicated vault folder separate from the starter, home, skills and config folders.');
  }
  if (existsSync(vault) && !statSync(vault).isDirectory()) throw new Error('The selected path is a file. Choose a vault folder.');
  return vault;
}

function projectFolder(input, vault, checkProjects = true) {
  const path = absolute(input, 'project');
  const dir = physical(path);
  if (nested(dir, vault) || nested(vault, dir)) throw new Error('Keep the project and vault in separate folders.');
  if (checkProjects && !existsSync(join(dir, '.git'))) {
    throw new Error('Choose a local Git project root containing .git or skip this project.');
  }
  return path;
}

function authorEmail(input) {
  const email = line(input);
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new Error('Enter the email address used on Git commits.');
  return email;
}

function repository(input) {
  if (typeof input !== 'string' || !/^[a-z\d][a-z\d-]*\/[a-z\d][a-z\d._-]*$/i.test(input)) {
    throw new Error('Choose a personal private GitHub repository in owner/repository format.');
  }
  return input;
}

function includePaths(paths) {
  if (!paths.length) throw new Error('Choose at least one Markdown file or folder.');
  for (const entry of paths) {
    if (typeof entry !== 'string' || !/^(?!\/)(?!.*(?:^|\/)\.)(?!.*\/\/)[^\\:\x00-\x1f]+(?:\.md|\/)$/.test(entry)) {
      throw new Error('Specify each note as a .md file or a folder with a trailing slash.');
    }
  }
  return paths;
}

export function validate(input, { checkProjects = true } = {}) {
  keys(input, Object.keys(defaults));
  checkSecrets(JSON.stringify(input), 'settings');
  const c = { ...defaults, ...input, vault: vaultFolder(input.vault) };
  c.language = line(c.language, 64);
  if (c.focus !== '') c.focus = line(c.focus, 500);
  for (const key of ['tools', 'sources', 'roles', 'projects', 'include']) {
    if (!Array.isArray(c[key])) throw new Error(key + ' must be an array');
  }
  if (typeof c.coach !== 'boolean' || c.tools.some(t => !Object.keys(skillDirs).includes(t)) ||
      c.sources.some(s => !sources.includes(s)) || !modes.includes(c.remote)) {
    throw new Error('Check tools, sources, coach or remote in the setup guide.');
  }
  if (['github', 'both'].includes(c.remote)) {
    repository(c.github);
    includePaths(c.include);
  } else if (c.github !== '' || c.include.length) throw new Error('Clear github and include for this mode.');
  const seen = new Set();
  function unique(name) {
    const key = name.normalize().toLowerCase();
    if (seen.has(key)) throw new Error('Duplicate name ' + name);
    seen.add(key);
  }
  c.projects = c.projects.map(p => {
    keys(p, ['area', 'name', 'path', 'email']);
    const path = projectFolder(p.path, c.vault, checkProjects);
    const name = label(p.name);
    if (!['Work', 'Personal'].includes(p.area)) throw new Error('Choose Work or Personal for ' + name);
    unique(p.area + '/' + name);
    return { name, area: p.area, path, email: authorEmail(p.email) };
  });
  c.roles = c.roles.map(r => {
    keys(r, ['name', 'purpose', 'style', 'output']);
    const name = label(r.name);
    unique(name);
    return { name, purpose: line(r.purpose, 500), style: line(r.style), output: line(r.output) };
  });
  return c;
}

function checkDirectory(path, allowLink = false) {
  const st = lstatSync(path, { throwIfNoEntry: false });
  if (!st || st.isDirectory()) return;
  if (allowLink && st.isSymbolicLink() && statSync(path, { throwIfNoEntry: false })?.isDirectory()) return;
  throw new Error('Expected a real directory at ' + path + '. Check for a file or link there.');
}

function regularFile(path) {
  const st = lstatSync(path, { throwIfNoEntry: false });
  return st?.isFile() && st.nlink === 1;
}

function checkConfigPath() {
  checkDirectory(dirname(dirname(configFile)), true);
  checkDirectory(dirname(configFile));
  const file = lstatSync(configFile, { throwIfNoEntry: false });
  if (file && (!file.isFile() || file.nlink !== 1)) throw new Error('Expected an unlinked settings file at ' + configFile);
  return !!file;
}

export function readConfig() {
  if (!checkConfigPath()) return;
  const text = readFileSync(configFile, 'utf8');
  try {
    const settings = JSON.parse(text);
    if (settings && typeof settings === 'object' && !Array.isArray(settings)) return settings;
  } catch {
    // Node's parse errors may quote private settings. Only report the path.
  }
  throw new Error('Invalid settings JSON. Check the file or restore a backup at ' + configFile);
}

export function load() {
  const raw = readConfig();
  if (!raw) throw new Error('Run node src/cli.js setup first.');
  const c = validate(raw, { checkProjects: false });
  if (c.vault !== raw.vault || !existsSync(c.vault)) throw new Error('Configured vault moved or missing. Verify the folder before setup.');
  return c;
}

export function saveConfig(config) {
  checkConfigPath();
  mkdirSync(dirname(configFile), { recursive: true, mode: 0o700 });
  const tmp = configFile + '.' + randomUUID();
  writeFileSync(tmp, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  renameSync(tmp, configFile);
}

export function vaults() {
  const base = process.platform === 'darwin' ? join(homedir(), 'Library', 'Application Support') :
    process.platform === 'win32' ? process.env.APPDATA || join(homedir(), 'AppData', 'Roaming') :
      process.env.XDG_CONFIG_HOME || join(homedir(), '.config');
  const registry = join(base, 'obsidian', 'obsidian.json');
  if (!existsSync(registry)) return [];
  let entries;
  try {
    entries = JSON.parse(readFileSync(registry, 'utf8'))?.vaults;
  } catch {
    throw new Error('Unable to read the Obsidian registry. Confirm the vault folder in Obsidian.');
  }
  const paths = Object.values(entries ?? {})
    .filter(v => typeof v?.path === 'string' && isAbsolute(v.path) && statSync(v.path, { throwIfNoEntry: false })?.isDirectory())
    .sort((a, b) => Number(!!b.open) - Number(!!a.open) || (b.ts ?? 0) - (a.ts ?? 0))
    .map(v => v.path);
  return [...new Set(paths)];
}

export function install(c, dry = false) {
  const files = [];
  for (const tool of new Set(c.tools)) {
    const base = join(homedir(), skillDirs[tool], 'skills');
    checkDirectory(dirname(base));
    checkDirectory(base);
    for (const skill of ['obsidian-sync', ...(c.coach ? ['coach'] : [])]) {
      const dir = join(base, skill);
      const marker = join(dir, 'starter-path.txt');
      const target = join(dir, 'SKILL.md');
      const body = readFileSync(join(starter, 'skills', skill, 'SKILL.md'), 'utf8');
      if (lstatSync(dir, { throwIfNoEntry: false })) {
        if (lstatSync(dir).isDirectory() && regularFile(marker) && regularFile(target) &&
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
  const cancel = new AbortController();
  rl.once('SIGINT', () => cancel.abort());
  rl.once('close', () => cancel.abort());
  async function ask(prompt, fallback = '', parse = line) {
    const question = prompt + (fallback ? ' [' + fallback + ']' : '') + ' ';
    while (true) {
      const value = (await rl.question(question, { signal: cancel.signal })).trim() || fallback;
      try { return parse(value); }
      catch (error) { console.log(error.message); }
    }
  }
  const choice = options => value => {
    const option = options.find(o => o.toLowerCase() === value.toLowerCase());
    if (!option) throw new Error('Choose from ' + options.join(', ') + '.');
    return option;
  };
  const list = text => text.split(',').map(s => s.trim()).filter(Boolean);
  const selections = (text, options) => /^(none|skip|no|neither)$/i.test(text)
    ? [] : [...new Set(list(text).map(choice(options)))];
  const yes = async prompt => ask(prompt + ' (y/N)', '', text => {
    if (/^(y|yes)$/i.test(text)) return true;
    if (/^(n|no|skip)?$/i.test(text)) return false;
    throw new Error('Answer yes or no.');
  });
  try {
    console.log('Second Brain · local setup. Connect an existing remote to its own fresh folder first.');
    const c = { ...defaults, projects: [], roles: [] };
    c.vault = await ask('New or confirmed local vault path?', defaults.vault, vaultFolder);
    c.tools = await ask('Install skills for Codex, Claude or both? Enter skips installation.', '', text =>
      /^both$/i.test(text) ? Object.keys(skillDirs) : selections(text.replace(/claude code/ig, 'claude'), Object.keys(skillDirs)));
    c.language = await ask('Preferred language for the agent?', defaults.language, v => line(v, 64));
    c.focus = await ask('What do you want to remember? Optional.', '', v => v && line(v, 500));
    c.remote = await ask('Sync mode? local / obsidian / github / both', 'local', choice(modes));
    if (['both', 'github'].includes(c.remote)) {
      c.github = await ask('Separate private GitHub vault (owner/repository)?', '', repository);
      c.include = await ask('Markdown to include? e.g. Home.md,Daily Notes/,Weekly Summaries/', '', v => includePaths(list(v)));
    }
    while (await yes('Track a local Git project?')) {
      const name = await ask('Display name?', '', label);
      const area = await ask('Work or Personal?', 'Work', choice(['Work', 'Personal']));
      const path = await ask('Repository root path? Enter skips this project.', '', v => v && projectFolder(v, c.vault));
      if (path) c.projects.push({ name, area, path, email: await ask('Exact commit author email?', '', authorEmail) });
    }
    c.sources = await ask('Optional agent sources (' + sources.join(', ') + ')? Enter skips.', '', v => selections(v, sources));
    while (await yes('Create a custom role note?')) {
      c.roles.push({ name: await ask('Role name?', '', label), purpose: await ask('What should it help you do?', '', v => line(v, 500)),
        style: await ask('How should it respond?'), output: await ask('What should it produce?') });
    }
    c.coach = await yes('Enable optional coach?');
    const config = validate(c);
    console.log(config);
    if (!await yes('Save settings, install selected skills and create missing notes?')) return;
    return config;
  } catch (error) {
    if (!cancel.signal.aborted) throw error;
  } finally { rl.close(); }
}
