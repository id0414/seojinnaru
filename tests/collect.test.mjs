import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseYoutubeFeed, parseNewsFeed, titleSimilarity, normalizeTitle, decodeEntities, todayKST } from '../scripts/lib.mjs';
import { mergeVideos } from '../scripts/videos.mjs';
import { mergeArticles, buildClusters } from '../scripts/news.mjs';

const config = { mustInclude: '박서진', contextWords: ['가수', '콘서트', '닻별', '민화'], keepDays: 60 };
const ago = (days) => new Date(Date.parse('2026-12-01T00:00:00Z') - days * 86400000).toISOString();
const NOW = Date.parse('2026-12-01T00:00:00Z');

test('유튜브 RSS에서 영상과 쇼츠를 구분해 읽는다', () => {
  const xml = `<feed><title>테스트채널</title>
    <entry><yt:videoId>abc</yt:videoId><yt:channelId>UC1</yt:channelId><title>일반 &amp; 영상</title>
      <link rel="alternate" href="https://www.youtube.com/watch?v=abc"/><published>2026-11-30T01:00:00+00:00</published></entry>
    <entry><yt:videoId>def</yt:videoId><yt:channelId>UC1</yt:channelId><title>쇼츠</title>
      <link rel="alternate" href="https://www.youtube.com/shorts/def"/><published>2026-11-29T01:00:00+00:00</published></entry>
  </feed>`;
  const vids = parseYoutubeFeed(xml);
  assert.equal(vids.length, 2);
  assert.equal(vids[0].title, '일반 & 영상');
  assert.equal(vids[0].isShort, false);
  assert.equal(vids[1].isShort, true);
  assert.equal(vids[0].channel, '테스트채널');
});

test('구글 뉴스 RSS에서 제목 끝의 언론사 이름을 뗀다', () => {
  const xml = `<rss><channel><item><title>박서진, 콘서트 예매 시작 - 톱스타뉴스</title>
    <link>https://news.example/a</link><pubDate>Sat, 21 Nov 2026 17:24:07 GMT</pubDate>
    <source url="https://topstar">톱스타뉴스</source></item></channel></rss>`;
  const [a] = parseNewsFeed(xml);
  assert.equal(a.title, '박서진, 콘서트 예매 시작');
  assert.equal(a.outlet, '톱스타뉴스');
  assert.equal(a.published, '2026-11-21T17:24:07.000Z');
});

test('HTML 특수 문자를 풀어 쓴다', () => {
  assert.equal(decodeEntities('&lt;갓&gt; &#39;닻별&#39; &#x2764;'), "<갓> '닻별' ❤");
});

test('영상은 같은 id를 한 번만 남기고 최신순으로 정렬한다', () => {
  const merged = mergeVideos(
    [{ id: 'a', title: '옛 제목', published: '2026-11-01' }],
    [{ id: 'a', title: '새 제목', published: '2026-11-01' }, { id: 'b', title: 'b', published: '2026-11-02' }],
  );
  assert.deepEqual(merged.map((v) => v.id), ['b', 'a']);
  assert.equal(merged[1].title, '새 제목');
});

test('기사: 이름이 없는 기사, 같은 주소, 같은 언론사의 같은 제목은 거른다', () => {
  const incoming = [
    { title: '박서진 콘서트 소식', outlet: 'A', url: 'u1', published: ago(1) },
    { title: '박서진 콘서트 소식', outlet: 'A', url: 'u1-copy', published: ago(1) },
    { title: '다른 가수 소식', outlet: 'B', url: 'u2', published: ago(1) },
    { title: '박서진 오래된 소식', outlet: 'C', url: 'u3', published: ago(90) },
  ];
  const merged = mergeArticles([{ title: '박서진 콘서트 소식', outlet: 'A', url: 'u1', published: ago(1) }], incoming, config, NOW);
  assert.deepEqual(merged.map((a) => a.url), ['u1']);
});

test('비슷한 제목은 비슷하다고, 다른 소식은 다르다고 본다', () => {
  assert.ok(titleSimilarity('박서진, 전주 콘서트 예매 시작…1월 9~10일 모악당', '박서진 전주 콘서트 예매 시작 1월 모악당 공연') >= 0.6);
  assert.ok(titleSimilarity('박서진, 전주 콘서트 예매 시작', '박서진 팬클럽 김장나눔 성금 기탁') < 0.4);
  assert.equal(normalizeTitle('[단독] 박서진, ‘갓’!'), '박서진갓');
});

test('묶음: 비슷한 제목은 묶고, overrides가 규칙보다 우선한다', () => {
  const arts = [
    { title: '박서진 전주 콘서트 예매 시작', outlet: 'A', url: 'a', published: ago(1) },
    { title: '박서진, 전주 콘서트 예매 시작했다', outlet: 'B', url: 'b', published: ago(1) },
    { title: '보령 민화 전시에 박서진 작품', outlet: 'C', url: 'c', published: ago(2) },
    { title: '민화의 향연, 가수 박서진 작품도', outlet: 'D', url: 'd', published: ago(1.5) },
    { title: '박서진 선수 결승골', outlet: 'E', url: 'e', published: ago(1) },
  ];
  const plain = buildClusters(arts, config, {});
  assert.equal(plain.find((c) => c.articles.some((a) => a.url === 'a')).articles.length, 2);
  assert.equal(plain.find((c) => c.url === 'e').needsReview, true);

  const fixed = buildClusters(arts, config, { groups: [['c', 'd']], split: ['b'], hide: ['e'] });
  assert.equal(fixed.find((c) => c.articles.some((a) => a.url === 'c')).articles.length, 2);
  assert.equal(fixed.find((c) => c.articles.some((a) => a.url === 'a')).articles.length, 1);
  assert.equal(fixed.some((c) => c.url === 'e'), false);

  const approved = buildClusters(arts, config, { approve: ['e'] });
  assert.equal(approved.find((c) => c.url === 'e').needsReview, false);

  const titled = buildClusters(arts, config, { groups: [{ title: '보령 민화 전시', urls: ['c', 'd'] }] });
  const g = titled.find((c) => c.title === '보령 민화 전시');
  assert.equal(g.customTitle, true);
  assert.equal(g.articles.length, 2);
  assert.equal(g.url, 'c', '대표 기사는 처음 보도한 기사');
});

test('한국 시간 날짜를 쓴다 (UTC 15시는 한국 다음 날 0시)', () => {
  assert.equal(todayKST(Date.parse('2026-12-01T15:00:00Z')), '2026-12-02');
  assert.equal(todayKST(Date.parse('2026-12-01T14:59:00Z')), '2026-12-01');
});

test('markOwner: 운영자 채널 영상에만 owner 표시, 설정에서 빼면 표시도 빠짐', async () => {
  const { markOwner } = await import('../scripts/videos.mjs');
  const vids = [{ id: 'a', channelId: 'UC1' }, { id: 'b', channelId: 'UC2', owner: true }];
  assert.deepEqual(markOwner(vids, [{ channelId: 'UC1', owner: true }, { channelId: 'UC2' }]),
    [{ id: 'a', channelId: 'UC1', owner: true }, { id: 'b', channelId: 'UC2' }]);
});
