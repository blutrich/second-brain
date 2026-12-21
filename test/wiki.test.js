import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lint } from '../src/lint.js';
import { sync } from '../src/notes.js';
import { readNotes, readNote } from '../src/vault.js';
import { ingest, search, fileAnswer } from '../src/wiki.js';

const day = '2025-01-01';
const sample = { title: 'Library hours', origin: 'Public schedule v1', text: 'Open until 7pm.\n~~~\n[[No link]]',
  summary: 'The library closes at seven.', topics: [{ name: 'Opening hours', claim: 'Open until 7 pm.' }] };

function fixture(t) {
  const vault = mkdtempSync(join(tmpdir(), 'wiki-'));
  t.after(() => rmSync(vault, { recursive: true, force: true }));
  sync({ vault, language: 'English', roles: [] }, day, { setup: true });
  return vault;
}

test('ingest, retrieve and file a cited answer with stable links across repeated operations', t => {
  const vault = fixture(t);
  assert.ok(readNote(vault, 'Weekly Summaries/2024-12-30.md'));
  ingest(vault, sample, day, true);
  assert.equal(search(vault, 'library').length, 0);
  const { summary } = ingest(vault, sample, day);
  const raw = readNote(vault, 'Sources/library-hours.md');
  assert.ok(raw.includes(sample.text));
  assert.deepEqual(ingest(vault, sample, '2025-01-03').files, []);
  assert.ok(search(vault, 'closes').some(r => r.file === summary));
  const answer = { title: 'Planning a visit', claims: [{ text: 'Get there before 7 pm.', cite: summary }] };
  assert.equal(fileAnswer(vault, answer, day).files.length, 3);
  assert.deepEqual(fileAnswer(vault, answer, day).files, []);
  assert.deepEqual(lint(readNotes(vault), day), []);
  assert.equal(readNote(vault, 'Sources/library-hours.md'), raw);
});

test('unverified citations, reused origins, different titles for one source and unsafe input cannot mutate the wiki', t => {
  const vault = fixture(t);
  const { summary } = ingest(vault, sample, day);
  const before = readNotes(vault);
  for (const claim of [null, { text: 'New', cite: [summary] }, { text: 'New', cite: 'Wiki/Summaries/absent.md' }]) {
    assert.throws(() => fileAnswer(vault, { title: 'Test', claims: [claim] }, day), /Cite an existing summary/);
  }
  assert.throws(() => ingest(vault, null, day), /source object/);
  for (const change of [{ title: 'Different' }, { text: 'Changed' }, { title: '../outside' }, { origin: 'bad', text: 'sk-' + 'b'.repeat(30) }]) {
    assert.throws(() => ingest(vault, { ...sample, ...change }, day));
  }
  assert.deepEqual(readNotes(vault), before);
});

test('shared topic links two sources, conflicting claims stay visible', t => {
  const vault = fixture(t);
  ingest(vault, sample, day);
  ingest(vault, { title: 'Weekend hours', origin: 'Weekend notice', text: 'Closed', summary: 'Closed',
    topics: [{ name: 'Opening hours', claim: 'Weekend closure', conflict: true }] }, day);
  assert.deepEqual(lint(readNotes(vault), day).map(r => r.kind), ['conflict']);
});

test('a quotation of a captured note cannot impersonate its source metadata', t => {
  const vault = fixture(t);
  ingest(vault, sample, day);
  const quoted = readNote(vault, 'Sources/library-hours.md');
  ingest(vault, { title: 'Anthology', origin: 'Collected extracts', summary: 'A quotation.', text: quoted }, day);
  assert.deepEqual(ingest(vault, { ...sample, text: sample.text.replaceAll('\n', '\r\n') }, day).files, []);
  assert.throws(() => ingest(vault, { ...sample, origin: 'Another copy', title: 'Copy' }, day), /already captured/);
  assert.deepEqual(lint(readNotes(vault), day), []);
});

test('ambiguous topic slugs and malformed conflict flags fail before any changes', t => {
  const vault = fixture(t);
  const before = readNotes(vault);
  const topic = sample.topics[0];
  for (const extra of [{ name: 'Opening_hours' }, { name: 'Other', conflict: 'true' }]) {
    assert.throws(() => ingest(vault, { ...sample, topics: [topic, { claim: 'Closed', ...extra }] }, day));
    assert.deepEqual(readNotes(vault), before);
  }
});

test('CLI finds multilingual evidence on long lines, files a citation and keeps personal notes out of default search', t => {
  const home = mkdtempSync(join(tmpdir(), 'wiki-cli-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const cli = fileURLToPath(new URL('../src/cli.js', import.meta.url));
  const run = (command, input, ...args) => JSON.parse(execFileSync(process.execPath, [cli, command, ...args], {
    env: { HOME: home, USERPROFILE: home, PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
    cwd: home, input: JSON.stringify(input ?? null), encoding: 'utf8',
  }));
  run('setup', { vault: join(home, 'Vault'), tools: [], language: 'Français' }, '--stdin');
  run('capture', { source: 'session', text: 'privatephrase' });
  assert.deepEqual(run('search', null, 'privatephrase'), []);
  assert.equal(run('search', null, 'privatephrase', '--all').length, 1);
  const source = { title: 'Café du matin', origin: '公告', summary: 'La salle ouvre à midi.',
    text: 'פתוח '.repeat(80) + 'École de musique' };
  const { summary } = run('ingest', source);
  assert.equal(summary, 'Wiki/Summaries/café-du-matin.md');
  const results = run('search', null, 'école'.normalize('NFD'));
  assert.equal(results.length, 1);
  assert.match(results[0].excerpt, /École de musique/);
  assert.equal(readNote(join(home, 'Vault'), results[0].file).split('\n')[results[0].line - 1], source.text);
  const claim = { text: 'פתוח בצהריים', cite: summary };
  const answer = { title: 'שעות ביקור', claims: [claim] };
  assert.equal(run('answer', answer, '--dry-run').files.length, 3);
  const saved = run('answer', answer);
  assert.deepEqual(run('answer', answer).files, []);
  assert.equal(run('search', null, 'בצהריים')[0].file, saved.answer);
  assert.deepEqual(run('lint').findings, []);
});
