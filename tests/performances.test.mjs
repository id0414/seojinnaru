import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const {items} = JSON.parse(read('data/performances.json'));
test('공연 아카이브: 고유 행사와 영상 ID, 날짜, 영상 유형',()=>{
  const events=new Set(),ids=new Set();
  assert.ok(items.length>0);
  for(const e of items){
    assert.match(e.date,/^\d{4}-\d{2}-\d{2}$/);
    assert.ok(e.id && !events.has(e.id) && e.title && e.place);
    events.add(e.id);
    assert.ok(e.videos.length>0);
    for(const v of e.videos){
      assert.match(v.id,/^[A-Za-z0-9_-]{11}$/);
      assert.ok(!ids.has(v.id) && v.title && v.channel);
      assert.equal(typeof v.isShort,'boolean');
      ids.add(v.id);
    }
  }
});
test('공연 아카이브: 홈 메뉴에서 연결되고 홈으로 돌아갈 수 있다',()=>{
  assert.match(read('index.html'),/href="\/performances\/">공연 직캠/);
  assert.match(read('performances/index.html'),/href="\/".*홈으로/);
  assert.match(read('sitemap.xml'),/https:\/\/jinnaru\.com\/performances\//);
});
