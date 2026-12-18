// 첫 화면 미리 그리기.
// data/*.json으로 assets/app.js의 화면 코드를 그대로 돌려 index.html의 각 칸을 채운다.
//  - 방문자는 처음부터 내용이 채워진 페이지를 받는다(화면 흔들림 없음, 네이버·구글이 내용을 읽음).
//  - 브라우저는 그 위에 같은 화면을 다시 그린다(남은 시간·지난 일정 등 최신으로).
// 사용: node scripts/render.mjs   (실패해도 index.html은 그대로 두고 종료 코드 1)

import { readFile, writeFile } from 'node:fs/promises';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { FDocument, FNode } from './ssr-dom.mjs';
import { renderRss } from './rss.mjs';
import { renderSections } from './sections.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const p = (f) => ROOT + f;

// 내용을 채울 칸(안쪽 전체를 바꿈)과 숨김 여부만 맞출 칸
const FILL = ['updated', 'vote-list', 'next', 'sch-filter', 'sch-list', 'con-tour', 'con-list',
  'news-list', 'vid-filter', 'vid-list', 'kara-desc', 'kara-list'];
const HIDE = ['vote', 'nav-vote', 'news-more', 'vid-more', 'karaoke', 'nav-karaoke'];
const HOME_FILL = ['updated', 'next', 'con-tour', 'con-list', 'vote-list', 'news-list', 'vid-list', 'performance-preview'];

async function readJson(f, fallback) {
  try { return JSON.parse(await readFile(p(f), 'utf8')); } catch { return fallback; }
}

// index.html 안에서 id가 붙은 요소의 시작 태그와 짝이 맞는 닫는 태그 위치를 찾는다.
export function locate(html, id) {
  const re = new RegExp(`<([a-zA-Z][\\w-]*)\\b[^>]*\\bid="${id}"[^>]*>`);
  const m = re.exec(html);
  if (!m) throw new Error(`index.html에 id="${id}" 칸이 없음`);
  const tag = m[1].toLowerCase();
  const openStart = m.index;
  const openEnd = m.index + m[0].length;
  const tagRe = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
  tagRe.lastIndex = openEnd;
  let depth = 1;
  let t;
  while ((t = tagRe.exec(html))) {
    depth += t[1] ? -1 : 1;
    if (depth === 0) return { tag, openStart, openEnd, closeStart: t.index, openTag: m[0] };
  }
  throw new Error(`id="${id}" 칸의 닫는 태그를 못 찾음`);
}

export function fillHtml(html, filled, hidden) {
  for (const [id, inner] of Object.entries(filled)) {
    const at = locate(html, id);
    html = html.slice(0, at.openEnd) + inner + html.slice(at.closeStart);
  }
  for (const [id, isHidden] of Object.entries(hidden)) {
    const at = locate(html, id);
    let tag = at.openTag.replace(/\s+hidden(?=[\s>])/, '');
    if (isHidden) tag = tag.replace(/>$/, ' hidden>');
    html = html.slice(0, at.openStart) + tag + html.slice(at.openEnd);
  }
  return html;
}

export async function renderPage({ now } = {}) {
  const [appSrc, voteSrc] = await Promise.all([
    readFile(p('assets/app.js'), 'utf8'), readFile(p('assets/votes.js'), 'utf8'),
  ]);
  const [schedule, concerts, news, videos, meta, karaoke, votes, performances] = await Promise.all([
    readJson('data/schedule.json', { items: [] }),
    readJson('data/concerts.json', { items: [] }),
    readJson('data/news.json', { clusters: [] }),
    readJson('data/videos.json', { videos: [] }),
    readJson('data/meta.json', {}),
    readJson('data/karaoke.json', { songs: [] }),
    readJson('data/votes.json', { items: [] }),
    readJson('data/performances.json', { items: [] }),
  ]);

  const document = new FDocument();
  // 다음 일정 칸은 머리(D-day·제목)를 다시 쓰므로 틀과 같은 모양으로 미리 만든다.
  const next = document.getElementById('next');
  const head = document.createElement('div');
  head.className = 'next-head';
  const dday = document.createElement('span');
  dday.className = 'dday'; dday.setAttribute('id', 'next-dday'); dday.textContent = 'D-?';
  const h2 = document.createElement('h2');
  h2.setAttribute('id', 'next-h'); h2.textContent = '다음 일정';
  head.append(dday, h2);
  next.append(head);
  for (const id of HIDE) document.getElementById(id).hidden = true;

  const RealDate = Date;
  const fixed = now ? new RealDate(now).getTime() : RealDate.now();
  class FixedDate extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(fixed); }
    static now() { return fixed; }
  }
  const ctx = {
    SJ_SSR: {}, document, Node: FNode, URL, console,
    Date: FixedDate,
    location: { href: 'https://jinnaru.com/' },
    navigator: { userAgent: 'render', platform: '', maxTouchPoints: 0 },
    setInterval: () => 0, clearInterval: () => {}, setTimeout: () => 0,
    fetch: () => Promise.reject(new Error('미리 그리기에서는 쓰지 않음')),
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(voteSrc, ctx, { filename: 'votes.js' });
  vm.runInContext(appSrc, ctx, { filename: 'app.js' });
  const app = ctx.SJ_SSR.app;
  if (!app) throw new Error('app.js가 미리 그리기용 함수를 내보내지 않음');

  app.applyData({ schedule, concerts, news, videos, meta, performances });
  app.renderAll();
  app.renderKaraoke(karaoke);
  app.state.votes = votes.items || [];
  app.renderVotes();

  const filled = {};
  for (const id of FILL) filled[id] = document.getElementById(id).innerHTML;
  const hidden = {};
  for (const id of HIDE) hidden[id] = document.getElementById(id).hidden;
  app.renderKaraoke(karaoke, true);
  const fullKaraoke = document.getElementById('kara-list').innerHTML;
  app.renderHome();
  const homeFilled = Object.fromEntries(HOME_FILL.map(id => [id, document.getElementById(id).innerHTML]));
  return { filled, hidden, fullKaraoke, homeFilled };
}

// index.html을 다시 채운다. 바뀌었으면 true.
export async function renderIndex() {
  const { filled, hidden, fullKaraoke, homeFilled } = await renderPage();
  const before = await readFile(p('index.html'), 'utf8');
  // 브라우저와 CDN의 오래된 CSS/JS 캐시가 새 HTML에 섞이지 않게 파일 내용으로 버전을 만든다.
  let after = fillHtml(before, homeFilled, {});
  for (const asset of ['style.css', 'app.js', 'votes.js']) {
    const version = createHash('sha256').update(await readFile(p('assets/' + asset))).digest('hex').slice(0, 12);
    const path = 'assets/' + asset;
    const re = new RegExp('(["])(/?' + path.replace('.', '\\.') + ')(?:\\?v=[a-f0-9]+)?(["])', 'g');
    after = after.replace(re, (_, open, url, close) => open + url + '?v=' + version + close);
  }
  const template = await readFile(p('scripts/section-template.html'), 'utf8');
  const inTemplate = entries => Object.fromEntries(Object.entries(entries).filter(([id]) => template.includes('id="'+id+'"')));
  const sectionSource = fillHtml(template, inTemplate(filled), inTemplate(hidden));
  const count = (id, re) => (filled[id].match(re) || []).length;
  const summary = `일정 ${count('sch-list', /class="row-btn sch-row/g)}, 기사 ${count('news-list', /class="row-btn news-btn/g)}, `
    + `영상 ${count('vid-list', /class="vid"/g)}, 투표 ${count('vote-list', /class="vote-card"/g)}`;
  await renderRss();
  const pagesChanged = await renderSections(ROOT, after, locate, fullKaraoke, sectionSource);
  if (after === before) return { changed: pagesChanged, summary };
  await writeFile(p('index.html'), after);
  return { changed: true, summary };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  renderIndex()
    .then((r) => console.log(`첫 화면 미리 그리기: ${r.changed ? '완료' : '바뀐 것 없음'} (${r.summary})`))
    .catch((e) => { console.error('첫 화면 미리 그리기 실패:', e.message); process.exitCode = 1; });
}
