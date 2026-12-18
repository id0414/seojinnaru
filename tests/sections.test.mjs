import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { SECTION_PAGES, makeSectionPage, makeSitemap, makeSectionHeader } from '../scripts/sections.mjs';
import { locate, renderPage, fillHtml } from '../scripts/render.mjs';
import { FDocument, FNode } from '../scripts/ssr-dom.mjs';

const read = (path) => readFile(new URL('../' + path, import.meta.url), 'utf8');
test('주제별 페이지: 메인 자료, 자기 주소, 제목, 홈 링크, GA4, 사이트맵', async () => {
  const home = await read('index.html');
  const { filled, hidden, fullKaraoke } = await renderPage({ now: '2026-12-18T12:00:00Z' });
  const template = await read('scripts/section-template.html');
  const inTemplate = entries => Object.fromEntries(Object.entries(entries).filter(([id]) => template.includes('id="'+id+'"')));
  const rendered = fillHtml(template, inTemplate(filled), inTemplate(hidden));
  const sitemap = await read('sitemap.xml');
  assert.equal(sitemap, makeSitemap());
  for (const p of SECTION_PAGES) {
    const html = await read(p.path + '/index.html');
    assert.ok(home.includes('href="/' + p.path + '/"'));
    assert.ok(html.includes('href="https://jinnaru.com/' + p.path + '/"'));
    assert.ok(html.includes('<title>' + p.title + ' · 서진나루</title>'));
    assert.ok(html.includes('aria-label="서진나루 홈"'));
    assert.ok(html.includes('src="/assets/analytics.js"'));
    assert.ok(html.includes('data-analytics-toggle'));
    assert.ok(sitemap.includes('<loc>https://jinnaru.com/' + p.path + '/</loc>'));
    const out = makeSectionPage(home, p, locate, fullKaraoke, rendered);
    assert.match(out, /<h1 /);
    const at = locate(out, p.id);
    assert.ok(at.closeStart - at.openEnd > 100);
    assert.equal((out.match(/<main\b/g) || []).length, 1);
  }
  const karaoke = await read('karaoke/index.html');
  const data = JSON.parse(await read('data/karaoke.json'));
  assert.equal((karaoke.match(/scope="row"/g) || []).length, data.songs.filter(s=>s.title&&(s.tj||s.ky)).length);
});

test('주제별 페이지: 해당 자료를 읽고 누락된 다른 섹션 없이 실행한다', async () => {
  const [app, votes] = await Promise.all([read('assets/app.js'), read('assets/votes.js')]);
  for (const p of SECTION_PAGES) {
    const html = await read(p.path + '/index.html');
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
    const doc = new FDocument();
    const get = doc.getElementById.bind(doc);
    doc.getElementById = (id) => ids.has(id) ? get(id) : null;
    doc.body = { dataset: { sectionPage: p.id } };
    const requested = [];
    const context = { SJ_SSR:{}, document:doc, Node:FNode, URL, Date, console, location:{href:'https://jinnaru.com/'+p.path+'/',hash:''}, navigator:{}, setInterval:()=>0, setTimeout:()=>0,
      fetch: async (path) => { requested.push(path); return {ok:true,json:async()=>JSON.parse(await read(path.slice(1)))}; } };
    vm.createContext(context);
    vm.runInContext(votes,context);
    vm.runInContext(app,context);
    await vm.runInContext('startSection()',context);
    assert.ok(requested.every(path=>path.startsWith('/data/')));
    assert.ok(requested.length <= (p.id==='schedule'?2:1));
  }
});

test('공연 직캠과 모든 주제별 페이지: 메뉴 구성과 현재 페이지 표시를 통일한다', async () => {
  for (const path of [...SECTION_PAGES.map(p => p.path), 'performances']) {
    const html = await read(path + '/index.html');
    assert.equal(html.match(/<header class="top">[\s\S]*?<\/header>/)?.[0], makeSectionHeader(path));
    assert.ok(html.includes('class="section-page"'));
    assert.match(html, new RegExp('href="/' + path + '/" aria-current="page"'));
  }
});
