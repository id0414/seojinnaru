// 기사 수집과 정리. 원본 기사는 data/news-articles.json에, 화면용 묶음은 data/news.json에 둔다.
import { fetchText, parseNewsFeed, normalizeTitle, clusterArticles } from './lib.mjs';

const DAY = 86400000;

export async function collectNews(config, { fetcher = fetchText } = {}) {
  const articles = [];
  const errors = [];
  for (const q of config.queries) {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=ko&gl=KR&ceid=KR:ko`;
    try {
      articles.push(...parseNewsFeed(await fetcher(url)));
    } catch (err) {
      errors.push(`기사 검색 "${q}": ${err.message}`);
    }
  }
  return { articles, errors };
}

// 같은 주소이거나, 같은 언론사의 같은 제목이면 하나만 남긴다. 처음 본 날짜(firstSeen)는 유지한다.
export function mergeArticles(existing, incoming, config, now = Date.now()) {
  const key = (a) => `${a.outlet}|${normalizeTitle(a.title)}`;
  const byUrl = new Map();
  const byKey = new Map();
  for (const a of existing) {
    byUrl.set(a.url, a);
    byKey.set(key(a), a);
  }
  for (const a of incoming) {
    if (!a.title.includes(config.mustInclude)) continue;
    if (byUrl.has(a.url) || byKey.has(key(a))) continue;
    const item = { ...a, firstSeen: new Date(now).toISOString() };
    byUrl.set(a.url, item);
    byKey.set(key(a), item);
  }
  const cutoff = now - config.keepDays * DAY;
  return [...byUrl.values()]
    .filter((a) => (Date.parse(a.published) || now) >= cutoff)
    .sort((a, b) => (b.published || '').localeCompare(a.published || ''));
}

// 화면에 보일 묶음을 만든다. overrides(사람·Claude의 판단)가 규칙보다 우선한다.
export function buildClusters(articles, config, overrides) {
  const hide = new Set(overrides.hide || []);
  const approve = new Set(overrides.approve || []);
  const split = new Set(overrides.split || []);
  const visible = articles.filter((a) => !hide.has(a.url));

  // groups의 한 묶음은 주소 목록이거나 { "title": "묶음 제목", "urls": [...] } 모양이다.
  const groups = (overrides.groups || []).map((g) => (Array.isArray(g) ? { urls: g } : g));
  const groupOf = new Map();
  groups.forEach((g, i) => (g.urls || []).forEach((url) => groupOf.set(url, i)));

  const forced = new Map();
  const loose = [];
  const alone = [];
  for (const a of visible) {
    if (groupOf.has(a.url)) {
      const i = groupOf.get(a.url);
      if (!forced.has(i)) forced.set(i, { title: groups[i].title, articles: [] });
      forced.get(i).articles.push(a);
    } else if (split.has(a.url)) {
      alone.push({ articles: [a] });
    } else {
      loose.push(a);
    }
  }

  const all = [...forced.values(), ...alone, ...clusterArticles(loose)];
  return all.map((c) => {
    // 최신 기사가 위로. 대표 기사는 처음 보도한 기사, 묶음 제목이 따로 있으면 그것을 쓴다.
    const arts = [...c.articles].sort((a, b) => (b.published || '').localeCompare(a.published || ''));
    const lead = arts[arts.length - 1];
    const latest = arts[0].published;
    const text = arts.map((a) => a.title).join(' ');
    const hasContext = config.contextWords.some((w) => text.includes(w));
    const reviewed = arts.some((a) => approve.has(a.url));
    return {
      id: normalizeTitle(lead.title).slice(0, 40) + '-' + (lead.published || '').slice(0, 10),
      title: c.title || lead.title,
      customTitle: !!c.title,
      outlet: lead.outlet,
      url: lead.url,
      published: lead.published,
      latest,
      needsReview: !hasContext && !reviewed,
      articles: arts.map(({ title, outlet, url, published }) => ({ title, outlet, url, published })),
    };
  }).sort((a, b) => (b.latest || '').localeCompare(a.latest || ''));
}
