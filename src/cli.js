import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { configFile, install, interview, load, saveConfig, validate, vaults } from './config.js';
import { localDate, readNotes } from './vault.js';
import { sync } from './notes.js';
import { ingest, search, fileAnswer } from './wiki.js';
import { lint } from './lint.js';
import { remote } from './github.js';

const [command, ...args] = process.argv.slice(2);
const today = localDate();
const dry = args.includes('--dry-run');
function stdin() {
  if (process.stdin.isTTY) throw new Error('Expected JSON via standard input.');
  try { return JSON.parse(readFileSync(0, 'utf8')); }
  catch { throw new Error('Expected valid JSON via standard input.'); }
}

async function main() {
  if (!command || ['help', '--help'].includes(command)) {
    return 'Second Brain · setup [--stdin] · vaults · doctor · sync [--today] · capture · ingest · answer · search "words" [--all] · lint · preview · push TOKEN · pull · restore --stdin';
  }
  if (command === 'vaults') return vaults();
  if (command === 'setup' || command === 'restore') {
    const c = args.includes('--stdin') ? validate(stdin()) : await interview();
    if (!c) return 'Cancelled';
    if (command === 'restore') {
      if (!args.includes('--stdin') || dry) throw new Error('Use restore --stdin with a fresh destination.');
      mkdirSync(c.vault, { recursive: true, mode: 0o700 });
      return remote(c, 'restore');
    }
    if (existsSync(configFile)) {
      const current = JSON.parse(readFileSync(configFile, 'utf8'));
      if (JSON.stringify(current) !== JSON.stringify(c) && !args.includes('--reconfigure')) {
        throw new Error('Existing settings left intact. Review ' + configFile + ' and use setup --reconfigure with all choices.');
      }
    }
    const skills = install(c, true);
    if (dry && !existsSync(c.vault)) return { vault: c.vault, skills, newVault: true, remote: c.remote };
    mkdirSync(c.vault, { recursive: true, mode: 0o700 });
    const result = sync(c, today, { setup: true, dry });
    if (!dry) {
      install(c);
      saveConfig(c);
    }
    return { vault: c.vault, skills, configFile, ...result, remote: c.remote, remoteTested: false };
  }
  const c = load();
  switch (command) {
    case 'doctor':
      return { vault: c.vault, configFile, remote: c.remote, github: c.github, include: c.include,
        home: existsSync(c.vault + '/Home.md'), language: c.language, coach: c.coach,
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
    case 'preview': case 'push': case 'pull':
      if (dry) throw new Error('Use preview to inspect a GitHub snapshot.');
      return remote(c, command, args[0]);
    default: throw new Error('Unknown command. Run node src/cli.js help');
  }
}

try {
  const result = await main();
  console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
} catch (err) {
  console.error(err.cmd ? 'Git or gh failed. Check the repository, authentication and network before retrying.' : err.message);
  process.exitCode = 1;
}
