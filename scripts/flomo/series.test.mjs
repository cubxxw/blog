import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { anchorOf } from './nav.mjs';
import { issue, noteCount, seriesTags, summary } from './series.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const files = globSync('content/{zh,en}/growth/posts/*-thought-notes.md', { cwd: root });
const months = new Set(files.map(file => file.split('/').at(-1).slice(0, 7)));

test('monthly notes use the calendar month, including leap years', () => {
  assert.ok(months.size);
  assert.deepEqual(issue('2024-02'), {
    zh: '2024年2月思考笔记', en: 'February 2024 Thought Notes', date: '2024-02-29T23:59:59+08:00',
  });
  assert.equal(issue('2026-12').zh, '2026年12月思考笔记');
  assert.equal(issue('2026-11').date, '2026-11-30T23:59:59+08:00');
  assert.throws(() => issue('2026-13'));
});

function checkIssue(lang, month) {
  const source = readFileSync(`${root}content/${lang}/growth/posts/${month}-thought-notes.md`, 'utf8');
  const [, front, body] = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const meta = YAML.parse(front);
  const expected = issue(month);
  assert.equal(meta.title, expected[lang]);
  assert.equal(meta.date, expected.date);
  assert.deepEqual(meta.tags.slice(0, 3), seriesTags);
  assert.equal(meta.showtoc, false);
  assert.doesNotMatch(body, /^# /m);
  const zh = lang === 'zh';
  const heading = zh ? '## 本月导航\n' : '## Quick Navigation\n';
  assert.equal(body.split(heading).length, 2);
  const nav = body.split(heading)[1].split('\n---\n')[0];
  const sections = body.split(/^## /m).slice(1);
  const topics = [];
  for (const section of sections) {
    const title = section.split('\n')[0];
    const count = section.split('<!--memo:').length - 1;
    if (!count) continue; // Essay, references and selected excerpts are outside the count.
    const anchor = anchorOf(title);
    const label = zh ? `${count} 条` : noteCount(count);
    assert.ok(nav.includes(`](#${anchor}) · ${label}\n`), `Missing topic or wrong count: ${title}`);
    topics.push(count);
  }
  const records = [...body.matchAll(/^<!--memo:([a-f0-9]+)-->\n### .+\n\n> (\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)/gm)];
  assert.ok(records.length && records.length === body.split('<!--memo:').length - 1);
  assert.ok(nav.includes(summary(lang, records.length, topics.length)));
  return { tags: meta.tags, topics, records: records.map(m => m.slice(1)) };
}

for (const month of [...months].sort()) {
  test(`${month} titles, dates, tags, navigation and bilingual records`, () => {
    assert.deepEqual(checkIssue('zh', month), checkIssue('en', month));
  });
}
