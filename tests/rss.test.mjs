import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildRss } from '../scripts/rss.mjs';

test('RSS: 대표 URL과 정상 XML 이스케이프, 검토 중 기사 제외', () => {
  const xml = buildRss({ schedule: { items: [] }, concerts: { items: [] },
    news: { clusters: [{ title: 'A & B <소식>', outlet: '언론사' }, { title: '검토 대기', needsReview: true }] },
    performances: { items: [{ title: '공연', date: '2026-12-10', videos: [] }] },
    meta: { updatedAt: '2026-12-16T08:00:00Z' } });
  assert.match(xml, /<rss version="2.0"/);
  assert.match(xml, /<link>https:\/\/jinnaru\.com\/performances\/<\/link>/);
  assert.match(xml, /A &amp;amp; B &amp;lt;소식&amp;gt;/);
  assert.doesNotMatch(xml, /검토 대기/);
  assert.equal((xml.match(/<item>/g) || []).length, 2);
});
test('파비콘: 정상 ICO 헤더와 16~64 크기', async () => {
  const data = await readFile(new URL('../favicon.ico', import.meta.url));
  assert.equal(data.readUInt16LE(0), 0);
  assert.equal(data.readUInt16LE(2), 1);
  const n = data.readUInt16LE(4);
  assert.equal(n, 4);
  const sizes = Array.from({length:n}, (_, i) => data[6 + i*16]).sort((a,b)=>a-b);
  assert.deepEqual(sizes, [16,32,48,64]);
});
