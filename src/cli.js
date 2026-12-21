import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { configFile, install, interview, load, readConfig, saveConfig, validate, vaults } from './config.js';
import { localDate, readNote, readNotes } from './vault.js';
import { sync } from './notes.js';
import { ingest, search, fileAnswer } from './wiki.js';
import { lint } from './lint.js';
import { remote } from './github.js';

const [command, ...args] = process.argv.slice(2);
const today = localDate();
const dry = args.includes('--dry-run');

// A misspelled preview option must never turn into a real write.
function checkArgs() {
  const json = ['--stdin', '--dry-run'];
  const flags = {
    setup: [...json, '--reconfigure'], restore: ['--stdin'], sync: ['--today', '--dry-run'],
    capture: json, ingest: json, answer: json, search: ['--all'],
    vaults: [], doctor: [], lint: [], preview: [], push: [], pull: [],
  };
  if (!Object.hasOwn(flags, command)) throw new Error('Unknown command. Run node src/cli.js help');
  if (command === 'restore' && !args.includes('--stdin')) throw new Error('Use restore --stdin with a fresh destination.');
  if (command === 'push' && (args.length !== 1 || !/^(replace-)?[a-f0-9]{64}$/.test(args[0]))) {
    throw new Error('Run preview first. Use push with the approved token.');
  }
  for (const arg of args) {
    if (flags[command].includes(arg) || command === 'push' || (command === 'search' && !arg.startsWith('--'))) continue;
    throw new Error('Unexpected argument for ' + command + '. Run node src/cli.js help');
  }
}

function stdin() {
  if (process.stdin.isTTY) throw new Error('Expected JSON via standard input.');
  try { return JSON.parse(readFileSync(0, 'utf8')); }
  catch { throw new Error('Expected valid JSON via standard input.'); }
}

async function main() {
  if (!command || ['help', '--help'].includes(command)) {
    return 'Second Brain · setup [--stdin] [--reconfigure] · vaults · doctor · sync [--today] · capture · ingest · answer · search "words" [--all] · lint · preview · push TOKEN · pull · restore --stdin\nUse --dry-run with setup, sync, capture, ingest or answer.';
  }
  checkArgs();
  if (command === 'vaults') return vaults();
  if (command === 'setup' || command === 'restore') {
    const c = args.includes('--stdin') ? validate(stdin(), { checkProjects: command === 'setup' }) : await interview();
    if (!c) return 'Cancelled';
    if (command === 'restore') {
      if (!['github', 'both'].includes(c.remote)) throw new Error('Restore requires a GitHub snapshot.');
      mkdirSync(c.vault, { recursive: true, mode: 0o700 });
      return remote(c, 'restore');
    }
    const current = readConfig();
    if (current !== undefined && !isDeepStrictEqual(current, c) && !args.includes('--reconfigure')) {
      throw new Error('Existing settings left intact. Review ' + configFile + ' and use setup --reconfigure with all choices.');
    }
    const skills = install(c, true);
    const newVault = !existsSync(c.vault);
    if (!dry) mkdirSync(c.vault, { recursive: true, mode: 0o700 });
    const result = sync(c, today, { setup: true, dry });
    if (!dry) {
      install(c);
      saveConfig(c);
    }
    return { vault: c.vault, newVault, skills, configFile, ...result, remote: c.remote, remoteTested: false };
  }
  const c = load();
  switch (command) {
    case 'doctor':
      return { vault: c.vault, configFile, remote: c.remote, github: c.github, include: c.include,
        home: Boolean(readNote(c.vault, 'Home.md')?.trim()), language: c.language, coach: c.coach,
        roles: c.roles.map(r => r.name), sources: c.sources, projects: c.projects.map(p => p.name),
        tools: c.tools, missingSkills: install(c, true), remoteTested: false };
    case 'sync': return sync(c, today, { dry, days: args.includes('--today') ? 1 : 7 });
    case 'capture': return sync(c, today, { dry, capture: stdin() });
    case 'answer': return fileAnswer(c.vault, stdin(), today, dry);
    case 'ingest': return ingest(c.vault, stdin(), today, dry);
    case 'search': return search(c.vault, args.filter(a => a !== '--all').join(' '), args.includes('--all'));
    case 'lint': {
      const notes = readNotes(c.vault);
      const findings = lint(notes, today);
      if (findings.length) process.exitCode = 2;
      return { notes: notes.size, findings };
    }
    case 'preview': case 'push': case 'pull': return remote(c, command, args[0]);
  }
}

try {
  const result = await main();
  console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
} catch (err) {
  console.error(err.cmd ? 'Git or gh failed. Check the repository, authentication and network before retrying.' : err.message);
  process.exitCode = 1;
}
