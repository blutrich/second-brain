import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { isAbsolute } from 'node:path';

function git(cwd, ...args) {
  // An invoking hook or shell may point Git at a different repository.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  return execFileSync('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', ...args], {
    cwd,
    env: { ...env, GIT_ALLOW_PROTOCOL: '', GIT_NO_LAZY_FETCH: '1' },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 16 * 1024 * 1024,
  });
}

function localDay(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function readCommits(path, email, start, end) {
  // Use NULs between fields and records so punctuation in a subject is harmless.
  const fields = git(path, 'log', '--all', '--no-show-signature', '--no-notes', '--no-patch',
    `--since-as-filter=@${start}`, `--until=@${end - 1}`,
    '-z', '--format=%ct%x00%H%x00%ae%x00%s', '--').split('\0');
  const matches = [];
  for (let i = 0; i + 3 < fields.length; i += 4) {
    const [time, hash, author, subject] = fields.slice(i, i + 4);
    if (author.toLowerCase() === email.toLowerCase()) matches.push({ time, hash, subject });
  }
  matches.sort((a, b) => a.time - b.time || a.hash.localeCompare(b.hash));
  return matches.map(({ time, hash, subject }) => ({
    date: localDay(new Date(time * 1000)), hash, subject,
  }));
}

export function scanProjects(projects, today, days = 7) {
  if (!Number.isInteger(days) || days < 1 || days > 7) throw new RangeError('Expected 1 to 7 days');
  const midnight = new Date(`${today}T00:00:00`);
  if (Number.isNaN(midnight.getTime()) || localDay(midnight) !== today) {
    throw new RangeError('Expected a local date in YYYY-MM-DD format');
  }
  // Calendar days can be 23 or 25 hours long.
  const end = midnight.setDate(midnight.getDate() + 1) / 1000;
  const start = midnight.setDate(midnight.getDate() - days) / 1000;

  return projects.map(({ name, path, area, email }) => {
    if (!isAbsolute(path)) throw new Error(`Expected an absolute project path for ${name}`);
    const root = git(path, 'rev-parse', '--show-toplevel').replace(/\r?\n$/, '');
    if (realpathSync(root) !== realpathSync(path)) {
      throw new Error(`Expected a Git repository root at ${path}`);
    }
    const commits = readCommits(path, email, start, end);
    const dirty = git(path, 'status', '--porcelain=v1', '--untracked-files=normal').length > 0;
    return { name, area, commits, dirty };
  });
}
