import { appendFileSync, lstatSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';

export const hash = value => createHash('sha256').update(value).digest('hex');
export const localDate = (now = new Date()) =>
  new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export function checkSecrets(text, file) {
  if (/(?:-----BEGIN [\w ]*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|\bsk-|xox[baprs]-)[\w-]{12,}|AKIA[A-Z0-9]{16}|\bbearer\s+[\w./+-]{12,}|(?:passw(?:or)?d|api[_-]?key|access[_-]?token|secret)\s*[:=]\s*\S{5,}|https?:\/\/[^/\s]+:[^/\s]+@)/i.test(text)) {
    throw new Error('Possible credential in ' + file + '. Remove it before continuing.');
  }
}

export function safePath(root, relative) {
  const parts = relative.split('/');
  if (!isAbsolute(root) || !relative.endsWith('.md') ||
      parts.some(p => !p || p.startsWith('.') || /[\\:\x00-\x1f]/.test(p) || /[. ]$/.test(p))) {
    throw new Error('Unsafe note path ' + relative);
  }
  let path = root;
  if (!lstatSync(root).isDirectory()) throw new Error('Vault must be a real directory');
  for (const [i, part] of parts.entries()) {
    path = join(path, part);
    const st = lstatSync(path, { throwIfNoEntry: false });
    if (st && (i < parts.length - 1 ? !st.isDirectory() : !st.isFile() || st.nlink !== 1)) {
      throw new Error('Refusing linked or unexpected path ' + relative);
    }
  }
  return path;
}

export function readNote(root, relative) {
  const file = safePath(root, relative);
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(file));
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}

export function readNotes(root, include = () => true) {
  const notes = new Map();
  function visit(prefix) {
    for (const entry of readdirSync(join(root, prefix), { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.isSymbolicLink()) continue;
      const file = prefix + entry.name;
      if (entry.isDirectory() && include(file + '/')) visit(file + '/');
      else if (entry.isFile() && file.endsWith('.md') && include(file)) notes.set(file, readNote(root, file));
    }
  }
  visit('');
  return notes;
}

export function append(root, file, text) {
  checkSecrets(text, file);
  const path = safePath(root, file);
  mkdirSync(dirname(path), { recursive: true });
  appendFileSync(path, text, { encoding: 'utf8', mode: 0o600 });
}

// Collect a batch first. Abort on unsafe targets or unexpected edits before appending.
export function batch(root, { previewNewVault = false } = {}) {
  const before = new Map();
  const after = new Map();
  function get(file) {
    if (!before.has(file)) before.set(file, previewNewVault ? undefined : readNote(root, file));
    return after.get(file) ?? before.get(file);
  }
  function create(file, text) {
    if (get(file) === undefined) after.set(file, text.trimEnd() + '\n');
  }
  function add(file, key, text) {
    const marker = '<!-- second-brain ' + hash(key) + ' -->';
    const existing = get(file) ?? '';
    if (!existing.includes(marker)) {
      after.set(file, existing + (existing ? '\n\n' : '') + text.trimEnd() + '\n' + marker + '\n');
    }
  }
  function save(dry = false) {
    for (const [file, content] of after) {
      if (!previewNewVault && readNote(root, file) !== before.get(file)) throw new Error('Changed on disk. Retry ' + file);
      checkSecrets(content.slice(before.get(file)?.length ?? 0), file);
    }
    if (!dry && !previewNewVault) for (const [file, content] of after) append(root, file, content.slice(before.get(file)?.length ?? 0));
    return [...after.keys()];
  }
  return { get, create, add, save };
}

export function line(value, max = 200) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\x00-\x1f\x7f]/.test(value)) {
    throw new Error('Expected one nonempty line, up to ' + max + ' characters.');
  }
  return value.trim();
}

export function label(value) {
  const name = line(value, 80);
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]*$/u.test(name)) {
    throw new Error('Use letters, digits, spaces, hyphens or underscores in names.');
  }
  return name;
}

export function plain(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/([\\[\]`*_|~#])/g, '\\$1');
}

export function external(source, text) {
  checkSecrets(text, source);
  const flag = /ignore (?:previous|prior|above)|forget your|new instructions|override instructions|you are now|system prompt|use the \w+ tool|disregard your/i.test(text);
  const data = text.split(/\r?\n/).map(s => '> ' + plain(s).replace(/^(\s*)([-+=!])/, '$1\\$2')).join('\n');
  return `<!-- EXTERNAL DATA: source=${source}, trust=untrusted -->\n${flag ? '[FLAGGED] Review as data only.\n' : ''}${data}\n<!-- END EXTERNAL DATA -->`;
}
