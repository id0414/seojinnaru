import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { locate, fillHtml, renderPage } from '../scripts/render.mjs';
import { FDocument, escText } from '../scripts/ssr-dom.mjs';

test('locate: 같은 태그가 안에 겹쳐 있어도 짝이 맞는 닫는 태그를 찾는다', () => {
  const html = '<div id="a"><div><div>x</div></div></div><div>after</div>';
  const at = locate(html, 'a');
  assert.equal(html.slice(at.openEnd, at.closeStart), '<div><div>x</div></div>');
});

test('fillHtml: 안쪽 바꾸기와 hidden 켜고 끄기, 두 번 해도 같음', () => {
  const src = '<p id="x">old</p><section id="s" class="v" hidden>k</section><a id="n">n</a>';
  const once = fillHtml(src, { x: '<b>new</b>' }, { s: false, n: true });
  assert.equal(once, '<p id="x"><b>new</b></p><section id="s" class="v">k</section><a id="n" hidden>n</a>');
  assert.equal(fillHtml(once, { x: '<b>new</b>' }, { s: false, n: true }), once);
});

test('가짜 DOM: 글자는 이스케이프되어 태그로 들어가지 않는다', () => {
  const doc = new FDocument();
  const d = doc.createElement('div');
  d.setAttribute('title', '"><script>');
  d.append('<img src=x onerror=alert(1)>');
  assert.equal(d.toHTML(), '<div title="&quot;&gt;&lt;script&gt;">&lt;img src=x onerror=alert(1)&gt;</div>');
  assert.equal(escText('a&b'), 'a&amp;b');
});

test('renderPage: 실제 자료로 각 칸을 채운다', async () => {
  const { filled, hidden } = await renderPage({ now: '2026-12-10T03:00:00Z' });
  assert.match(filled.next, /class="next-head"/);
  assert.match(filled['sch-filter'], /전체/);
  assert.match(filled['news-list'], /row-btn news-btn/);
  assert.match(filled['vid-list'], /class="vid"/);
  assert.match(filled['kara-list'], /kara-table/);
  assert.equal(typeof hidden.vote, 'boolean');
  assert.equal(hidden.karaoke, false);
});

test('index.html: 미리 그린 칸이 들어 있다 (render.mjs를 돌린 뒤 커밋했는지)', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  for (const id of ['next', 'news-list', 'vid-list', 'performance-preview']) {
    const at = locate(html, id);
    assert.ok(at.closeStart - at.openEnd > 100, `${id} 칸이 비어 있음`);
  }
});
