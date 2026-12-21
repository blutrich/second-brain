import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lint } from '../src/lint.js';

const today = '2026-03-31';
const check = notes => lint(new Map(Object.entries(notes)), today);

test('resolves aliases, suffixes, relative links, embedded notes and source citations', () => {
  assert.deepEqual(check({
    'Home.md': '[[Wiki/Index#Contents|Notes]] [[#Start]] ![[photo.jpg|200]] [[book.pdf]]',
    'Wiki/Index.md': '![[./Log.md]] [[Summaries/one|Read]]',
    'Wiki/Log.md': '[[../Home]]',
    'Sources/one.md': '# Original',
    'Wiki/Summaries/one.md': '[[Sources/one|Original]] [[Wiki/Topics/one]]',
    'Wiki/Topics/one.md': '[[Wiki/Summaries/one#^evidence]]',
  }), []);
});

test('reports unresolved links and orphans deterministically without counting self-links', () => {
  const notes = new Map([
    ['B/Note.md', '[[B/Note]]'],
    ['A/Note.md', ''],
    ['Home.md', '[[Note|Which?]] [[Missing.md#What]] [[A/Note]]'],
  ]);
  const issues = lint(notes, today);
  assert.deepEqual(issues, [
    { kind: 'ambiguous-link', file: 'Home.md', detail: '[[Note]] matches A/Note.md, B/Note.md' },
    { kind: 'broken-link', file: 'Home.md', detail: '[[Missing.md]]' },
    { kind: 'orphan', file: 'B/Note.md', detail: 'No incoming links from other notes' },
  ]);
  assert.deepEqual(lint(new Map([...notes].reverse()), today), issues);
});

test('excludes fenced, inline and external data from all checks', () => {
  const body = [
    '`[[Bad]] TODO`',
    '````js', '```', '[[Bad]]', '````',
    '~~~', 'TBD [[Bad]]', '~~~',
    '<!-- EXTERNAL DATA: source=clip, trust=untrusted -->',
    '> [!conflict] [[Bad]] {{name}}',
    '<!-- END EXTERNAL DATA -->',
    '> [!conflict] Resolved',
  ].join('\n');
  assert.deepEqual(check({ 'Home.md': body }), []);
  assert.deepEqual(check({ 'Home.md': body + '\n> [!conflict] Details\nTBD' }).map(i => i.kind),
    ['placeholder', 'conflict']);
});

test('checks both sides of source pairs and only accepts resolved topic citations', () => {
  const issues = check({
    'Home.md': '[[Sources/a]] [[Sources/b]] [[Summaries/b]] [[Summaries/c]] [[Topics/d]]',
    'Sources/a.md': '',
    'Sources/b.md': '',
    'Wiki/Summaries/b.md': '[[Sources/a]]',
    'Wiki/Summaries/c.md': '',
    'Wiki/Topics/d.md': '[[Home]]',
  });
  assert.deepEqual(issues.map(i => i.kind), ['missing-summary', 'dangling-source', 'dangling-source', 'uncited-topic']);
});

test('uses only the latest changelog date and allows exactly 30 days', () => {
  const issues = check({
    'Home.md': '[[A/Project Memory]] [[B/Project Memory]] [[C/Project Memory]]',
    'A/Project Memory.md': '# Project',
    'B/Project Memory.md': '## Changelog\n### 2026-02-28\n## Plan\n### 2026-03-31',
    'C/Project Memory.md': '## Changelog\n### 2026-03-01 - done\n### 2025-12-01',
  });
  assert.deepEqual(issues.map(i => [i.file, i.kind]), [
    ['A/Project Memory.md', 'missing-changelog'],
    ['B/Project Memory.md', 'stale-project'],
  ]);
});

test('a marker quoted inside a code fence cannot suppress later findings', () => {
  const body = ['~~~~text', '<!-- EXTERNAL DATA: source=clip -->', '~~~', '[[Quoted]]', '~~~~', '[[Missing]]'].join('\n');
  assert.deepEqual(check({ 'Home.md': body }), [{ kind: 'broken-link', file: 'Home.md', detail: '[[Missing]]' }]);
});

test('canonically equivalent Unicode filenames resolve across links and source pairs', () => {
  const name = 'café'.normalize('NFD');
  assert.deepEqual(check({
    'Home.md': '[[Wiki/Summaries/café]]',
    ['Wiki/Summaries/' + name + '.md']: '[[Sources/café]]',
    'Sources/café.md': 'Evidence',
  }), []);
});
