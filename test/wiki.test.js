import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  ingest(vault, sample, day);
  const before = readNotes(vault);
  assert.throws(() => fileAnswer(vault, { title: 'Test', claims: [{ text: 'New', cite: 'Wiki/Summaries/absent.md' }] }, day));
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
