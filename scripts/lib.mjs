// 서진나루 수집 공통 함수. 외부 패키지 없이 Node 20+ 내장 기능만 사용한다.
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const UA = 'Mozilla/5.0 (compatible; SeojinnaruBot/1.0; fan site feed reader)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 요청이 많다(429)거나 서버 오류(5xx)면 사이트가 알려준 시간(없으면 10초, 30초)만큼 기다렸다가 두 번까지 다시 시도한다.
export async function fetchText(url, { timeoutMs = 20000, retries = 2 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.ok) return res.text();
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= retries) throw new Error(`HTTP ${res.status} ${url}`);
    const after = Number(res.headers.get('retry-after'));
    await sleep(Number.isFinite(after) && after > 0 ? Math.min(after, 120) * 1000 : [10000, 30000][attempt]);
  }
}

export async function readJson(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
}

// 중간에 실패해도 기존 파일이 깨지지 않도록 임시 파일에 쓴 뒤 바꿔치기한다.
export async function writeJson(path, data) {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  await writeFile(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  await rename(tmp, path);
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(s) {
  return String(s ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? decodeEntities(m[1]).trim() : '';
}

function attr(block, name, attrName) {
  const m = block.match(new RegExp(`<${name}\\s[^>]*${attrName}="([^"]*)"`));
  return m ? decodeEntities(m[1]) : '';
}

// 유튜브 채널 RSS (Atom) → 영상 목록
export function parseYoutubeFeed(xml) {
  const channel = tag(xml.split('<entry>')[0], 'title');
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => {
    const id = tag(e, 'yt:videoId');
    const link = attr(e, 'link', 'href');
    return {
      id,
      channelId: tag(e, 'yt:channelId'),
      channel,
      title: tag(e, 'title'),
      published: tag(e, 'published'),
      url: link || `https://www.youtube.com/watch?v=${id}`,
      isShort: link.includes('/shorts/'),
    };
  }).filter((v) => v.id);
}

// 구글 뉴스 RSS → 기사 목록. 제목 끝의 " - 언론사"는 떼어 낸다.
export function parseNewsFeed(xml) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => {
    const outlet = tag(it, 'source');
    let title = tag(it, 'title');
    if (outlet && title.endsWith(` - ${outlet}`)) title = title.slice(0, -(outlet.length + 3));
    const pub = tag(it, 'pubDate');
    return {
      title: title.trim(),
      outlet,
      url: tag(it, 'link'),
      published: pub ? new Date(pub).toISOString() : '',
    };
  }).filter((a) => a.title && a.url);
}

// 비교용 제목: 괄호 속 말머리, 문장부호, 공백을 없앤다.
export function normalizeTitle(t) {
  return String(t)
    .replace(/\[[^\]]*\]|【[^】]*】|<[^>]*>/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .toLowerCase();
}

function bigrams(s) {
  const out = new Set();
  for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2));
  return out;
}

// 두 제목이 얼마나 비슷한지 0~1 (글자 두 개씩 묶어 겹치는 비율)
export function titleSimilarity(a, b) {
  const A = bigrams(normalizeTitle(a));
  const B = bigrams(normalizeTitle(b));
  if (!A.size || !B.size) return 0;
  let common = 0;
  for (const g of A) if (B.has(g)) common++;
  return common / Math.min(A.size, B.size);
}

const DAY = 86400000;

// 같은 소식으로 보이는 기사를 묶는다. 규칙으로 확실한 것만 묶고, 애매한 것은 매일 작업에서 Claude가 다시 본다.
export function clusterArticles(articles, { threshold = 0.6, windowDays = 3 } = {}) {
  const sorted = [...articles].sort((a, b) => (b.published || '').localeCompare(a.published || ''));
  const clusters = [];
  for (const art of sorted) {
    const t = Date.parse(art.published) || 0;
    const hit = clusters.find((c) => c.articles.some((x) =>
      Math.abs((Date.parse(x.published) || 0) - t) <= windowDays * DAY &&
      (normalizeTitle(x.title) === normalizeTitle(art.title) || titleSimilarity(x.title, art.title) >= threshold)));
    if (hit) hit.articles.push(art);
    else clusters.push({ articles: [art] });
  }
  return clusters;
}

export function todayKST(now = Date.now()) {
  return new Date(now + 9 * 3600000).toISOString().slice(0, 10);
}
