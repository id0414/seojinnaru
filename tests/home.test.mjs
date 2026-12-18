import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { FDocument, FNode } from '../scripts/ssr-dom.mjs';
import { renderPage, locate } from '../scripts/render.mjs';
const read = path => readFile(new URL('../'+path,import.meta.url),'utf8');
const counts = (s, re) => (s.match(re)||[]).length;
test('요약 홈: 메뉴는 실제 주소로 연결되고 전체 목록은 개별 페이지에 유지', async () => {
  const html = await read('index.html');
  for (const path of ['schedule','concerts','vote','performances','news','videos','karaoke'])
    assert.ok(html.includes('href="/'+path+'/"'));
  assert.ok(!html.includes('id="sch-list"') && !html.includes('id="kara-list"'));
  assert.equal(counts(html,/class="row-btn news-btn"/g),3);
  assert.equal(counts(html,/class="vid"/g),2);
  assert.ok(counts(html,/class="con-card/g)<=1);
  assert.equal(counts(html,/class="row-btn home-performance"/g),2);
  const {filled,homeFilled}=await renderPage({now:'2026-12-18T12:00:00Z'});
  assert.ok(counts(filled['news-list'],/class="row-btn news-btn"/g)>counts(homeFilled['news-list'],/class="row-btn news-btn"/g));
  assert.ok(counts(filled['vid-list'],/class="vid"/g)>counts(homeFilled['vid-list'],/class="vid"/g));
  assert.match(homeFilled['performance-preview'],/href="\/performances\/#/);
});
test('요약 홈: 브라우저에서 없는 전체 목록을 만지지 않고 요약만 갱신',async()=>{
  const html=await read('index.html');
  const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
  const doc=new FDocument(), get=doc.getElementById.bind(doc);
  doc.getElementById=id=>ids.has(id)?get(id):null;
  doc.body={dataset:{},classList:{contains:()=>true}};
  const next=doc.getElementById('next'),head=doc.createElement('div');head.className='next-head';
  head.append(doc.getElementById('next-dday'));next.append(head);
  const context={SJ_SSR:{},document:doc,Node:FNode,URL,Date,console,location:{href:'https://jinnaru.com/',hash:''},navigator:{},setInterval:()=>0,setTimeout:()=>0,fetch:async path=>({ok:true,json:async()=>JSON.parse(await read(path.slice(1)))})};
  vm.createContext(context);vm.runInContext(await read('assets/votes.js'),context);vm.runInContext(await read('assets/app.js'),context);
  await vm.runInContext('start()',context);
  assert.equal(doc.getElementById('news-list').children.length,3);
  assert.equal(doc.getElementById('vid-list').children.length,2);
  assert.equal(doc.getElementById('performance-preview').children.length,2);
});

test('요약 홈: 진행 중인 투표가 다음 일정보다 먼저 표시된다', async () => {
  const html = await read('index.html');
  const vote = locate(html, 'vote');
  const schedule = locate(html, 'schedule');
  assert.ok(vote.openStart < schedule.openStart);
});
