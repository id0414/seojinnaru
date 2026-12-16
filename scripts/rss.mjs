// 사이트의 공개 자료를 RSS 2.0으로 내보낸다. 사용: node scripts/rss.mjs
// 외부 기사 본문은 포함하지 않고, 실제 사이트의 두 대표 URL만 피드 항목으로 사용한다.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const site = 'https://jinnaru.com/';
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const list = (values) => values.length ? '<ul>' + values.map((value) => '<li>' + esc(value) + '</li>').join('') + '</ul>' : '';
const date = (value) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toUTCString() : '';
const tag = (name, value) => '<' + name + '>' + esc(value) + '</' + name + '>';

export function buildRss({ schedule, concerts, news, performances, meta }) {
  const updated = date(meta.updatedAt);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  const upcoming = (schedule.items || []).filter((s) => (s.end || s.start) >= today && s.status !== '취소')
    .map((s) => [s.start, s.time, s.title, s.place].filter(Boolean).join(' · '));
  const tour = (concerts.items || []).filter((s) => (s.end || s.start) >= today)
    .map((s) => [s.start, s.city, s.venue, s.status].filter(Boolean).join(' · '));
  const headlines = (news.clusters || []).filter((s) => !s.needsReview).slice(0, 12)
    .map((s) => [s.title, s.outlet].filter(Boolean).join(' · '));
  const events = (performances.items || []).map((s) => [s.date, s.title, s.place, '영상 ' + (s.videos || []).length + '개'].filter(Boolean).join(' · '));
  const items = [
    { title: '서진나루 · 박서진 일정·콘서트·투표·소식 모음', link: site, published: updated,
      description: '<p>박서진 활동 일정, 전국투어 콘서트 예매, 진행 중인 투표, 기사와 영상, 노래방 번호를 모은 비공식 팬사이트입니다.</p>'
        + '<h2>활동 일정</h2>' + list(upcoming) + '<h2>콘서트</h2>' + list(tour) + '<h2>최근 소식</h2>' + list(headlines) },
    { title: '박서진 공연 직캠 모아보기 · 서진나루', link: site + 'performances/',
      description: '<p>공개 공연별 박서진 직캠과 쇼츠를 행사별로 확인할 수 있습니다.</p>' + list(events) },
  ];
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n'
    + tag('title', '서진나루') + '\n' + tag('link', site) + '\n'
    + tag('description', '박서진 활동 일정, 콘서트, 투표, 소식, 공연 직캠 정보') + '\n'
    + tag('language', 'ko-KR') + '\n'
    + '<atom:link href="' + site + 'rss.xml" rel="self" type="application/rss+xml"/>\n'
    + (updated ? tag('lastBuildDate', updated) + '\n' : '')
    + items.map((item) => '<item>\n' + tag('title', item.title) + '\n'
      + tag('link', item.link) + '\n<guid isPermaLink="true">' + esc(item.link) + '</guid>\n'
      + (item.published ? tag('pubDate', item.published) + '\n' : '')
      + tag('description', item.description) + '\n</item>').join('\n')
    + '\n</channel>\n</rss>\n';
}

export async function renderRss() {
  const names = ['schedule', 'concerts', 'news', 'performances', 'meta'];
  const values = await Promise.all(names.map(async (name) => JSON.parse(await readFile(join(root, 'data', name + '.json'), 'utf8'))));
  const xml = buildRss(Object.fromEntries(names.map((name, i) => [name, values[i]])));
  const path = join(root, 'rss.xml');
  const before = await readFile(path, 'utf8').catch(() => '');
  if (xml === before) return false;
  await writeFile(path + '.tmp', xml);
  await rename(path + '.tmp', path);
  return true;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  renderRss().then((changed) => console.log('RSS: ' + (changed ? '갱신 완료' : '바뀐 것 없음')))
    .catch((e) => { console.error('RSS 생성 실패:', e.message); process.exitCode = 1; });
}
