import { posix } from 'node:path';

function prose(markdown) {
  let closing;
  return markdown.split(/\r?\n/).map(line => {
    if (closing) {
      if (closing.test(line)) closing = null;
      return '';
    }
    const fence = line.match(/^\s*(`{3,}|~{3,})/)?.[1];
    if (fence) {
      closing = new RegExp(`^\\s*${fence[0]}{${fence.length},}\\s*$`);
      return '';
    }
    return line.replace(/(`+).*?\1/g, '');
  }).join('\n').replace(/<!--\s*EXTERNAL DATA:[\s\S]*?(?:<!--\s*END EXTERNAL DATA\s*-->|$)/gi, '');
}

// Index each suffix once so short links can resolve without a vault scan per link.
function resolver(files) {
  const index = new Map();
  for (const file of files) {
    const parts = file.normalize().toLowerCase().split('/');
    while (parts.length) {
      const key = parts.join('/');
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(file);
      parts.shift();
    }
  }
  return (file, target) => {
    const relative = /^\.{1,2}\//.test(target);
    const path = relative ? posix.join(posix.dirname(file), target) : target.replace(/^\//, '');
    const key = path.normalize().toLowerCase().replace(/\.md$/, '') + '.md';
    const hits = index.get(key) ?? [];
    const exact = hits.filter(hit => hit.normalize().toLowerCase() === key);
    return exact.length || relative || target.startsWith('/') ? exact : hits;
  };
}

function checkProject(body, today, report) {
  const section = body.split(/^##[ \t]+Changelog[ \t]*$/im)[1]?.split(/^#{1,2}[ \t]/m)[0];
  if (section === undefined) return report('missing-changelog', 'Missing ## Changelog');
  const dates = [...section.matchAll(/^###[ \t]+(\d{4}-\d{2}-\d{2})\b/gm)].map(m => m[1]);
  const latest = dates.sort().at(-1);
  if (latest && Date.parse(today) - Date.parse(latest) > 30 * 86_400_000) {
    report('stale-project', `Last changelog entry was ${latest}`);
  }
}

export function lint(notes, today) {
  const files = [...notes.keys()].sort();
  const resolve = resolver(files);
  const incoming = new Set();
  const issues = [];
  for (const file of files) {
    const report = (kind, detail) => issues.push({ kind, file, detail });
    const body = prose(notes.get(file));
    const links = new Set();
    for (const [, raw] of body.matchAll(/(?<!\\)\[\[([^\[\]\n]+)\]\]/g)) {
      const target = raw.split(/[|#]/, 1)[0].replace(/\\$/, '').trim();
      if (!target || target.startsWith('^') || /^\w+:\/\//.test(target)) continue;
      const hits = resolve(file, target);
      if (!hits.length && posix.extname(target) && !/\.md$/i.test(target)) continue;
      if (!hits.length) report('broken-link', `[[${target}]]`);
      else if (hits.length > 1) report('ambiguous-link', `[[${target}]] matches ${hits.join(', ')}`);
      else if (hits[0] !== file) {
        links.add(hits[0]);
        incoming.add(hits[0]);
      }
    }

    if (file.startsWith('Sources/')) {
      const summary = file.replace(/^Sources\//, 'Wiki/Summaries/');
      if (!resolve(file, '/' + summary).length) report('missing-summary', `Missing ${summary}`);
    }
    if (file.startsWith('Wiki/Summaries/')) {
      const source = file.replace(/^Wiki\/Summaries\//, 'Sources/');
      const [original] = resolve(file, '/' + source);
      if (!original) report('dangling-source', `Missing ${source}`);
      else if (!links.has(original)) report('dangling-source', `No link to ${source}`);
    }
    if (file.startsWith('Wiki/Topics/') && ![...links].some(link => /^(Sources|Wiki\/Summaries)\//.test(link))) {
      report('uncited-topic', 'Link to a source or summary');
    }
    if (posix.basename(file) === 'Project Memory.md') checkProject(body, today, report);
    const placeholder = body.match(/\b(?:TODO|TBD|FIXME|PLACEHOLDER)\b|\{\{[^{}\n]+\}\}/i);
    if (placeholder) report('placeholder', `Unfilled ${placeholder[0]}`);
    const conflicts = body.matchAll(/^>[ \t]*\[!conflict\](.*)$/gim);
    if ([...conflicts].some(([, title]) => !/\b(resolved|closed)\b/i.test(title))) {
      report('conflict', 'Open conflict callout');
    }
  }
  for (const file of files) {
    if (file !== 'Home.md' && !incoming.has(file)) {
      issues.push({ kind: 'orphan', file, detail: 'No incoming links from other notes' });
    }
  }
  return issues;
}
