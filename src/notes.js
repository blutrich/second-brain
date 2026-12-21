import { existsSync } from 'node:fs';
import { batch, external, line, plain } from './vault.js';
import { scanProjects } from './activity.js';

function monday(date) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}

const home = 'Home.md';
const daily = day => 'Daily Notes/' + day + '.md';
const weekly = day => 'Weekly Summaries/' + monday(day) + '.md';
const link = (file, name) => '[[' + file.slice(0, -3) + '|' + name + ']]';

function seed(c, b) {
  b.create(home, '# Second Brain\n\nOpen a daily note to capture work, or follow a source in the wiki.');
  b.create('Wiki/Index.md', '# Wiki\n\n[[Wiki/Log|History]] · [[Home]]\n\n## Reading list');
  b.create('Wiki/Log.md', '# Wiki history\n\n[[Wiki/Index|Index]]');
  b.add(home, 'wiki', '## Library\n\n[[Wiki/Index|Wiki]] · [[Wiki/Log|Ingestion history]]');
  const preferences = `Preferred language: ${plain(c.language)}${c.focus ? '\n\n' + plain(c.focus) : ''}`;
  b.create('My setup.md', '# My Second Brain');
  b.add('My setup.md', preferences, '## Preferences\n\n' + preferences);
  b.add(home, 'settings', '[[My setup|My preferences]]');
  for (const r of c.roles) {
    const file = 'Agents/' + r.name + '.md';
    b.create(file, '# ' + r.name);
    const profile = `## Purpose\n\n${plain(r.purpose)}\n\n## Style\n\n${plain(r.style)}\n\n## Output\n\n${plain(r.output)}`;
    b.add(file, profile, profile + '\n\nUse only the material I select. Ask before saving anything.');
    b.add(home, file, '- ' + link(file, r.name));
  }
  if (c.coach) {
    for (const [name, heading] of [['Profile', 'What I want to work on'], ['Next actions', 'My commitments'], ['Reviews', 'Check-ins']]) {
      const file = 'Coach/' + name + '.md';
      b.create(file, `# ${name}\n\n## ${heading}`);
      b.add(home, file, '- ' + link(file, 'Coach · ' + name));
    }
  }
}

function dayPages(day, b) {
  const file = daily(day);
  const week = weekly(day);
  b.create(file, `# ${day}\n\n#daily #dev · ${link(week, 'This week')}\n\n## Summary\n\n## Notes and ideas`);
  b.create(week, `# Week of ${monday(day)}\n\n#weekly #summary\n\n## Highlights\n\n## Lessons\n\n## Next week\n\n## Daily notes`);
  if (!b.get(file).includes('[[' + week.slice(0, -3))) b.add(file, week, link(week, 'This week'));
  b.add(week, file, '- ' + link(file, day));
  b.add(home, 'day/' + file, '- ' + link(file, day) + ' · ' + link(week, 'Week of ' + monday(day)));
}

export function sync(c, today, { setup = false, days = 7, dry = false, capture } = {}) {
  if (capture !== undefined && (!capture || typeof capture !== 'object' || Array.isArray(capture))) {
    throw new Error('Expected a capture object with text.');
  }
  const b = batch(c.vault, { previewNewVault: setup && dry && !existsSync(c.vault) });
  if (setup) seed(c, b);
  if (!b.get(home)?.trim()) throw new Error('Home.md missing or empty. Check vault and run setup.');
  const projects = setup || capture ? [] : scanProjects(c.projects, today, days);
  const dates = new Set([today]);
  for (const p of projects) for (const commit of p.commits) dates.add(commit.date);
  for (const day of [...dates].sort()) dayPages(day, b);

  if (capture) {
    const source = capture.source ?? 'session';
    if (!['session', 'summary', ...c.sources].includes(source)) throw new Error('Source not enabled.');
    const text = line(capture.text, 2000);
    const body = external(source, text);
    b.add(daily(today), source + text, '## ' + source + '\n\n' + body);
    if (source === 'summary') b.add(weekly(today), today + text, link(daily(today), today) + '\n\n' + body);
  }

  for (const p of projects) {
    if (!p.dirty && !p.commits.length) continue;
    const path = `${p.area}/Dev/${p.name}/Project Memory.md`;
    const project = link(path, p.name);
    b.create(path, `# ${p.name}\n\n#project-memory\n\n## Decisions\n\n## Lessons\n\n## Changelog`);
    if (!/^## Changelog\s*$/m.test(b.get(path))) b.add(path, 'history', '## Changelog');
    b.add(home, path, '- ' + project);
    for (const { date, hash, subject } of p.commits) {
      const entry = external('git', hash.slice(0, 10) + ' ' + subject);
      const key = path + hash;
      b.add(path, key, `### ${date}\n\n${link(daily(date), 'Daily note')}\n\n${entry}`);
      b.add(daily(date), key, `### ${project}\n\n${entry}`);
      b.add(weekly(date), key, `${link(daily(date), date)} · ${project}\n\n${entry}`);
    }
    if (p.dirty) b.add(daily(today), path + 'dirty', `- ${project} had uncommitted changes at capture time.`);
  }
  return { files: b.save(dry), projects: projects.map(p => ({ name: p.name, commits: p.commits.length, dirty: p.dirty })) };
}
