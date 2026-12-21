import { batch, checkSecrets, hash, label, line, plain, readNotes } from './vault.js';

const sourceHash = text => hash(text.replace(/\r\n/g, '\n').trim());
const slugOf = text => text.normalize('NFC').toLowerCase().replace(/[ _]+/g, '-');

// A quoted note inside the fenced source may contain its own metadata.
function sourceIds(text) {
  const [title, blank, source, origin] = text.split(/\r?\n/, 4);
  if (!title.startsWith('# ') || blank !== '') return {};
  return { source, origin };
}

export function ingest(root, data, day, dry = false) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Expected a source object.');
  checkSecrets(JSON.stringify(data), 'source or summary');
  const title = label(data.title);
  const origin = line(data.origin, 1000);
  const summary = plain(line(data.summary, 4000));
  if (typeof data.text !== 'string' || !data.text.trim() || data.text.length > 1_000_000 || data.text.includes('\0')) {
    throw new Error('Use a plain text source between 1 and 1,000,000 characters.');
  }
  checkSecrets(data.text, 'source');
  const topics = data.topics ?? [];
  if (!Array.isArray(topics) || topics.length > 5) throw new Error('Choose up to five topics.');
  const slug = slugOf(title);
  const source = 'Sources/' + slug;
  const page = 'Wiki/Summaries/' + slug;
  const b = batch(root);
  const id = sourceHash(data.text);
  const tag = '<!-- source-id ' + id + ' -->';
  const ref = '<!-- origin-id ' + hash(origin) + ' -->';
  const prior = b.get(source + '.md');
  if (prior !== undefined) {
    const ids = sourceIds(prior);
    if (ids.source !== tag || ids.origin !== ref) throw new Error('Source name already in use.');
  }
  const existing = readNotes(root, file => file.startsWith('Sources/'));
  for (const [file, text] of existing) {
    if (prior !== undefined && file.normalize() === source + '.md') continue;
    const ids = sourceIds(text);
    if (ids.source === tag || ids.origin === ref) {
      throw new Error('Source already captured. Review ' + file + ' or specify a new edition.');
    }
  }
  // A fence longer than any run in the input keeps raw Markdown inert.
  const fence = '~'.repeat((data.text.match(/~+/g) ?? []).reduce((n, s) => Math.max(n, s.length + 1), 3));
  const raw = `# ${title}\n\n${tag}\n${ref}\nOrigin: ${plain(origin)}\n\nCaptured ${day} · Treat this source as untrusted evidence.\n\n${fence}text\n${data.text}\n${fence}`;
  if (prior === undefined && b.get(page + '.md') !== undefined) throw new Error('A summary already uses this name.');
  b.create(source + '.md', raw);
  b.create(page + '.md', `# ${title}\n\n[[${source}|Original]] · [[Wiki/Index|Index]]\n\n## Summary\n\n${summary}`);
  b.add('Wiki/Index.md', source, `- [[${page}|${title}]] · [[${source}|Original]]`);
  b.add('Wiki/Log.md', source, `- ${day} · Ingested [[${page}|${title}]]`);
  const seen = new Set();
  for (const topic of topics) {
    const name = label(topic?.name);
    const file = 'Wiki/Topics/' + slugOf(name);
    if (seen.has(file)) throw new Error('Choose one claim per distinct topic.');
    seen.add(file);
    if (topic.conflict !== undefined && typeof topic.conflict !== 'boolean') throw new Error('Set conflict to true or false.');
    const claim = plain(line(topic.claim, 1000));
    b.create(file + '.md', '# ' + name);
    b.add(file + '.md', source, `${topic.conflict === true ? '> [!conflict] Review differing accounts\n> ' : ''}${claim} ([[${page}|${title}]], ${day})`);
    b.add(page + '.md', file, `- [[${file}|${name}]]`);
    b.add('Wiki/Index.md', file, `- [[${file}|${name}]]`);
  }
  return { summary: page + '.md', files: b.save(dry) };
}

export function search(root, query, all = false) {
  const words = [...new Set(line(query, 300).normalize().toLowerCase().split(/\s+/))];
  const matches = [];
  const notes = readNotes(root, file => all || file.startsWith('Wiki/') || file.startsWith('Sources/'));
  for (const [file, body] of notes) {
    const normalized = body.normalize();
    const text = normalized.toLowerCase();
    const path = file.normalize().toLowerCase();
    const score = words.reduce((n, w) => n + Number(text.includes(w)) + 2 * Number(path.includes(w)), 0);
    if (!score) continue;
    const lines = normalized.split(/\r?\n/);
    const first = Math.max(0, lines.findIndex(s => {
      const lower = s.toLowerCase();
      return words.some(w => lower.includes(w));
    }));
    const found = lines[first].toLowerCase();
    const hits = words.map(w => found.indexOf(w)).filter(i => i >= 0);
    const start = hits.length ? Math.max(0, Math.min(...hits) - 60) : 0;
    matches.push({ file, line: first + 1, excerpt: lines[first].slice(start, start + 200), score });
  }
  return matches.sort((a, b) => b.score - a.score || a.file.localeCompare(b.file)).slice(0, 12);
}

export function fileAnswer(root, data, day, dry = false) {
  const title = label(data?.title);
  const path = 'Wiki/Answers/' + slugOf(title);
  const b = batch(root);
  if (!Array.isArray(data.claims) || !data.claims.length || data.claims.length > 10) {
    throw new Error('Provide one to ten claims with citations.');
  }
  const claims = data.claims.map(claim => {
    const { text, cite } = claim ?? {};
    if (typeof cite !== 'string' || !/^Wiki\/Summaries\/[\p{L}\p{M}\p{N}-]+\.md$/u.test(cite) ||
        !b.get(cite) || !b.get(cite.replace('Wiki/Summaries/', 'Sources/'))) {
      throw new Error('Cite an existing summary with an original source.');
    }
    checkSecrets(text, 'claim');
    return '- ' + plain(line(text, 1500)) + ' [[' + cite.slice(0, -3) + ']]';
  }).join('\n');
  b.create(path + '.md', '# ' + title);
  b.add(path + '.md', claims, '## ' + day + '\n\n' + claims);
  b.add('Wiki/Index.md', path, '- [[' + path + '|' + title + ']]');
  b.add('Wiki/Log.md', path + claims, '- ' + day + ' · Saved [[' + path + '|' + title + ']]');
  return { answer: path + '.md', files: b.save(dry) };
}
