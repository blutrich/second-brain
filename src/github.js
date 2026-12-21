import { execFileSync } from 'node:child_process';
import { lstatSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { join } from 'node:path';
import { append, checkSecrets, hash, readNote, readNotes, safePath } from './vault.js';

const bufferLimit = 64 * 1024 * 1024;
const sentinel = '.second-brain';
const version = 'second-brain v1\n';
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

// Keep the caller's repository, credential helpers, URL rewrites and hooks out of this operation.
function commands(cwd) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  Object.assign(env, {
    GH_HOST: 'github.com', GH_PROMPT_DISABLED: '1',
    GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0',
    GIT_ALLOW_PROTOCOL: 'https',
  });
  const run = (tool, args, input) => execFileSync(tool, args, {
    cwd, env, input, stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: bufferLimit,
  });
  const git = (args, input) => run('git', [
    '-c', 'core.hooksPath=' + join(cwd, 'no-hooks'),
    '-c', 'credential.helper=!gh auth git-credential',
    '-c', 'user.name=Second Brain', '-c', 'user.email=second-brain@users.noreply.github.com',
    ...args,
  ], input);
  const api = path => JSON.parse(run('gh', ['api', '--hostname', 'github.com', path]));
  return { git, api };
}

function verify(api, github) {
  const user = api('user');
  const repo = api('repos/' + github);
  if (!user.id || repo.owner?.id !== user.id || repo.full_name?.toLowerCase() !== github.toLowerCase() ||
      !repo.id || repo.private !== true || repo.visibility !== 'private' || repo.fork || repo.archived) {
    throw new Error('Use a dedicated private GitHub repository owned by the signed-in user.');
  }
  return repo.id;
}

function mainRef(git, url) {
  const refs = git(['ls-remote', '--refs', url]).toString().trim();
  if (!refs) return null;
  if (!/^[0-9a-f]{40}\trefs\/heads\/main$/.test(refs)) {
    throw new Error('Expected an empty repository or only the main branch.');
  }
  return refs.split('\t')[0];
}

function included(config, path) {
  // Walk only selected folders and the ancestors needed to reach a selection.
  return config.include.some(item => item === path ||
    (item.endsWith('/') && path.startsWith(item)) || (path.endsWith('/') && item.startsWith(path)));
}

// Two Git paths can point at the same local note on a case-insensitive filesystem.
function checkNames(paths) {
  const names = new Set();
  for (const path of [...new Set(paths)].map(p => p.normalize().toLowerCase()).sort()) {
    const parts = path.split('/');
    if (parts.some((_, i) => names.has(parts.slice(0, i + 1).join('/')))) {
      throw new Error('Conflicting snapshot paths. Check filenames and capitalization.');
    }
    names.add(path);
  }
}

// Read Git objects directly. Never check out a remote file or follow a remote symlink.
function download(git, url, head, config) {
  const notes = new Map();
  if (!head) return notes;
  git(['fetch', '--quiet', '--no-tags', '--depth=1', url, 'refs/heads/main']);
  if (git(['rev-parse', 'FETCH_HEAD']).toString().trim() !== head) throw new Error('Remote changed. Retry.');
  git(['read-tree', head]);
  const entries = decoder.decode(git(['ls-files', '-z', '--stage'])).split('\0').slice(0, -1);
  const blobs = entries.map(entry => {
    const match = /^100644 ([0-9a-f]{40}) 0\t(.+)$/.exec(entry);
    if (!match) throw new Error('Unexpected file type in snapshot.');
    const [, oid, file] = match;
    if (file !== sentinel) {
      if (!included(config, file)) throw new Error('Snapshot contains files outside configured includes.');
      safePath(config.vault, file);
      checkSecrets(file, 'a filename');
    }
    return { oid, file };
  });

  // One process for all notes. Batch output uses byte lengths, including for multibyte text.
  const data = git(['cat-file', '--batch'], blobs.map(b => b.oid + '\n').join(''));
  let offset = 0;
  for (const { file, oid } of blobs) {
    const end = data.indexOf(10, offset);
    const [id, type, length] = data.toString('ascii', offset, end).split(' ');
    if (id !== oid || type !== 'blob') throw new Error('Invalid snapshot object.');
    offset = end + 1;
    const text = decoder.decode(data.subarray(offset, offset + Number(length)));
    offset += Number(length) + 1;
    checkSecrets(text, file);
    notes.set(file, text);
  }
  if (notes.get(sentinel) !== version) throw new Error('Missing or invalid Second Brain snapshot marker.');
  notes.delete(sentinel);
  checkNames(notes.keys());
  return notes;
}

function receive(config, notes) {
  const updates = new Map();
  for (const [file, text] of notes) {
    const current = readNote(config.vault, file);
    if (current?.startsWith(text)) continue;
    if (!text.startsWith(current ?? '')) throw new Error('Divergent note. Review both copies of ' + file);
    const suffix = text.slice(current?.length ?? 0);
    checkSecrets(suffix, file);
    updates.set(file, suffix);
  }
  for (const [file, suffix] of updates) append(config.vault, file, suffix);
  return [...updates.keys()];
}

function propose(config, notes) {
  const changes = new Map();
  const replacements = [];
  const local = readNotes(config.vault, file => included(config, file));
  for (const file of [...local.keys()].sort()) {
    const text = local.get(file);
    const before = notes.get(file);
    if (text === before) continue;
    checkSecrets(file, 'a filename');
    checkSecrets(text, file);
    if (before !== undefined && !text.startsWith(before)) {
      if (config.remote === 'github' && before.startsWith(text)) throw new Error('Pull first. Remote ahead for ' + file);
      replacements.push(file);
    }
    changes.set(file, text);
  }
  // Include the remote-only notes, marker and Git headers in the restore budget.
  const snapshot = new Map([...notes, ...changes, [sentinel, version]]);
  checkNames(snapshot.keys());
  let bytes = 0;
  for (const [file, text] of snapshot) bytes += Buffer.byteLength(text) + Buffer.byteLength(file) + 128;
  if (bytes > bufferLimit) throw new Error('Snapshot too large for a 64 MiB restore. Choose a smaller collection.');
  return { changes, replacements };
}

function publish(git, url, head, changes) {
  const rows = [];
  if (!head) changes.set(sentinel, version);
  for (const [file, text] of changes) {
    const oid = git(['hash-object', '-w', '--stdin'], text).toString().trim();
    rows.push('100644 ' + oid + '\t' + file + '\0');
  }
  git(['update-index', '-z', '--index-info'], rows.join(''));
  const tree = git(['write-tree']).toString().trim();
  const commit = git(['commit-tree', tree, ...(head ? ['-p', head] : []), '-m', 'Save notes']).toString().trim();
  git(['push', '--quiet', url, commit + ':refs/heads/main']);
  if (mainRef(git, url) !== commit) throw new Error('Push attempted. Could not verify remote main.');
  return commit;
}

export function remote(config, command, approval) {
  const { github, vault } = config;
  if (!['preview', 'push', 'pull', 'restore'].includes(command) ||
      !['github', 'both'].includes(config.remote) || !Array.isArray(config.include) || !config.include.length ||
      !/^[a-z\d][a-z\d-]*\/[a-z\d][a-z\d._-]*$/i.test(github)) {
    throw new Error('Expected a GitHub snapshot command, owner/repository and explicit includes.');
  }
  if (command === 'pull' && config.remote === 'both') throw new Error('Use Obsidian Sync for updates in both mode.');
  if (!lstatSync(vault).isDirectory() || (command === 'restore' && readdirSync(vault).length)) {
    throw new Error('Expected a vault directory. Restore requires an empty folder.');
  }
  const cwd = mkdtempSync(join(tmpdir(), 'second-brain-'));
  try {
    const { git, api } = commands(cwd);
    const id = verify(api, github);
    const url = 'https://github.com/' + github + '.git';
    git(['init', '--quiet', '--template=', '--initial-branch=main']);
    const head = mainRef(git, url);
    const notes = download(git, url, head, config);
    if (command === 'pull' || command === 'restore') {
      if (!head) throw new Error('No snapshot available.');
      return { github, head, files: receive(config, notes) };
    }
    const { changes, replacements } = propose(config, notes);
    const files = [...changes.keys()];
    const digest = hash(JSON.stringify([github, id, head, [...changes], replacements]));
    const token = (replacements.length ? 'replace-' : '') + digest;
    if (command === 'preview') return { github, head, files, replacements, approval: token };
    if (approval !== token) throw new Error('Run preview again and approve the current snapshot.');
    if (!files.length) return { github, head, files, replacements };
    if (verify(api, github) !== id || mainRef(git, url) !== head) throw new Error('Remote changed. Preview again.');
    return { github, head: publish(git, url, head, changes), files, replacements };
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
