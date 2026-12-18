// 서진나루 화면. data/*.json을 읽어 그린다.
// 기사·영상 제목은 외부에서 온 글이므로 innerHTML을 쓰지 않고 글자로만 넣는다.
'use strict';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const NEWS_STEP = 8;
const VIDEO_STEP = 8;
const sectionPage = document.body?.dataset?.sectionPage || '';
const OWNER_PIN = 3; // 맨 앞에 고정할 운영자 채널 영상 수

const state = {
  schedule: [], concerts: [], tour: '', news: [], videos: [], meta: {}, votes: [], performances: [],
  schFilter: 'all', vidFilter: 'all', newsShown: NEWS_STEP, vidShown: VIDEO_STEP,
};

// ---------- 작은 도구 ----------
function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : String(c));
  }
  return node;
}

function safeUrl(u) {
  try {
    const url = new URL(u, location.href);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '#';
  } catch { return '#'; }
}

function extLink(href, cls, ...children) {
  return el('a', { href: safeUrl(href), class: cls, target: '_blank', rel: 'noopener' }, ...children);
}

// 한국 시간 기준 오늘 (YYYY-MM-DD)
function todayKST() {
  return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
}
function parseDay(s) { return new Date(s + 'T00:00:00+09:00'); }
function daysBetween(a, b) { return Math.round((parseDay(b) - parseDay(a)) / 86400000); }
// 한국 시간 정오는 UTC로도 같은 날이라 요일이 어긋나지 않는다.
function wd(s) { return WEEKDAYS[new Date(s + 'T12:00:00+09:00').getUTCDay()]; }
function md(s) { const [, m, d] = s.split('-'); return `${+m}월 ${+d}일`; }
function ymdDots(s) { const [y, m, d] = s.split('-'); return `${y}. ${+m}. ${+d}`; }
function dayRange(start, end) {
  if (!end || end === start) return `${md(start)} (${wd(start)})`;
  return `${md(start)} (${wd(start)}) – ${+end.split('-')[2]}일 (${wd(end)})`;
}
function shortDate(iso) {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 9 * 3600000);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
}
function statusClass(s) { return 's-' + String(s).replace(/\s+/g, '-'); }

async function load(path, fallback) {
  try {
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    return await res.json();
  } catch (err) {
    console.warn('불러오기 실패', path, err);
    return fallback;
  }
}

// ---------- 상세 팝업 ----------
const dlg = document.getElementById('dlg');
function openDialog({ kicker, title, body }) {
  document.getElementById('dlg-kicker').textContent = kicker || '';
  document.getElementById('dlg-title').textContent = title || '';
  document.getElementById('dlg-body').replaceChildren(...body.filter(Boolean));
  if (typeof dlg.showModal === 'function') dlg.showModal();
  else dlg.setAttribute('open', '');
}
document.getElementById('dlg-close').addEventListener('click', () => dlg.close());
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

function facts(rows) {
  return el('dl', { class: 'facts' }, rows.filter((r) => r[1]).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]));
}

// ---------- 카톡 공유 ----------
// 휴대폰 공유 창(카카오톡 선택)을 띄우고, 안 되면 글과 링크를 복사해 둔다.
// 링크 끝의 #sch:아이디 등은 받은 사람이 열면 그 팝업이 바로 뜨게 한다(openFromHash).
const SITE = 'https://jinnaru.com/';
const shareUrl = (kind, id) => `${SITE}#${kind}:${encodeURIComponent(id)}`;

function toast(msg) {
  const t = el('div', { class: 'toast', role: 'status' }, msg);
  (dlg.open ? dlg : document.body).append(t);
  setTimeout(() => t.remove(), 3500);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = el('textarea', { readonly: true, style: 'position:fixed;top:0;left:0;opacity:0' });
    ta.value = text;
    (dlg.open ? dlg : document.body).append(ta);
    ta.select();
    try { document.execCommand('copy'); } catch { /* 복사도 안 되면 안내만 */ }
    ta.remove();
  }
  toast('내용을 복사했어요. 카카오톡 대화방에 붙여넣기 하세요.');
}

async function shareText(text) {
  if (navigator.share) {
    try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  copyText(text);
}

function shareButton(text) {
  return el('div', { class: 'btns share-row' },
    el('button', { type: 'button', class: 'btn btn-share', onclick: () => shareText(text) }, '카톡으로 보내기'));
}

// 공유받은 링크로 들어오면 해당 팝업을 연다.
function openFromHash() {
  const m = /^#(sch|con|vote):(.+)$/.exec(location.hash || '');
  if (!m) return;
  const id = decodeURIComponent(m[2]);
  const section = { sch: 'schedule', con: 'concert', vote: 'vote' }[m[1]];
  const go = () => { const sec = document.getElementById(section); if (sec && !sec.hidden) sec.scrollIntoView(); };
  if (m[1] === 'sch') { const s = state.schedule.find((x) => x.id === id); go(); if (s) openSchedule(s); }
  if (m[1] === 'con') { const c = state.concerts.find((x) => x.id === id); go(); if (c) openConcert(c); }
  if (m[1] === 'vote') {
    const v = state.votes.find((x) => x.id === id);
    const dl = v && SJVote.nextDeadline(v, new Date());
    go();
    if (v && dl) openVote(v, dl);
    else toast('이 투표는 마감되었어요. 진행 중인 투표를 확인해 주세요.');
  }
}
dlg.addEventListener('close', () => {
  if (/^#(sch|con|vote):/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
});

// ---------- 다음 일정 ----------
function upcoming(items, today) {
  return items.filter((s) => (s.end || s.start) >= today).sort((a, b) => a.start.localeCompare(b.start));
}

function renderNext(summary = false) {
  const today = todayKST();
  const next = upcoming(state.schedule, today).find((s) => s.status !== '취소');
  const box = document.getElementById('next');
  const head = box.querySelector('.next-head');
  const dday = document.getElementById('next-dday');
  if (!next) {
    dday.textContent = '—';
    box.replaceChildren(head, el('p', { class: 'muted-on-yellow' }, '예정된 일정이 아직 없습니다. 새 소식이 들어오면 바로 올리겠습니다.'));
    return;
  }
  const diff = daysBetween(today, next.start);
  dday.textContent = diff > 0 ? `D-${diff}` : (next.end && today <= next.end && diff < 0 ? '진행 중' : 'D-DAY');

  const children = [
    head,
    el('div', { class: 'next-title' }, next.title),
    el('div', { class: 'next-when' }, `${dayRange(next.start, next.end)}${next.time ? ' ' + next.time : ''}`, el('br'), next.place),
  ];
  if (next.note) children.push(el('p', { class: 'muted-on-yellow' }, next.note));
  children.push(el('div', { class: 'btns' }, el('button', { type: 'button', class: 'btn', onclick: () => openSchedule(next) }, '자세히 보기')));

  const concert = upcoming(state.concerts, today).find((c) => c.status === '예매 중' && c.id !== next.concertId);
  if (concert && !summary) {
    const d = daysBetween(today, concert.start);
    children.push(el('div', { class: 'next-foot' }, el('a', { href: '#concert' }, `${concert.city} 콘서트 ${d > 0 ? 'D-' + d : 'D-DAY'} · 예매 정보 보기`)));
  }
  box.replaceChildren(...children);
}

// ---------- 활동 일정 ----------
function openSchedule(s) {
  const concert = s.concertId && state.concerts.find((c) => c.id === s.concertId);
  const links = (s.sources || []).map((src) => extLink(src.url, 'btn-line', src.label));
  if (concert) links.unshift(el('button', { type: 'button', class: 'btn', onclick: () => openConcert(concert) }, '예매 정보 보기'));
  openDialog({
    kicker: `${s.type} 일정`,
    title: s.title,
    body: [
      facts([
        ['날짜', dayRange(s.start, s.end)],
        ['시간', s.time],
        ['장소', s.place],
        ['참고', s.note],
        ['상태', s.status],
      ]),
      el('p', { class: 'note' }, `${s.checked ? `마지막 확인 ${md(s.checked)} · ` : ''}일정은 주최 측 사정으로 바뀔 수 있습니다.`),
      links.length ? el('div', { class: 'btns' }, links) : null,
      shareButton(`[박서진 일정] ${s.title}\n${dayRange(s.start, s.end)}${s.time ? ' ' + s.time : ''}${s.place ? ' · ' + s.place : ''}\n${shareUrl('sch', s.id)}`),
    ],
  });
}

function renderScheduleFilter() {
  const box = document.getElementById('sch-filter');
  box.replaceChildren(...[['all', '전체'], ['행사', '행사'], ['방송', '방송'], ['콘서트', '콘서트']].map(([key, label]) =>
    el('button', {
      type: 'button', class: 'chip', 'aria-pressed': String(state.schFilter === key),
      onclick: () => { state.schFilter = key; renderScheduleFilter(); renderSchedule(); },
    }, label)));
}

function renderSchedule() {
  const today = todayKST();
  const list = upcoming(state.schedule, today).filter((s) => state.schFilter === 'all' || s.type === state.schFilter);
  const box = document.getElementById('sch-list');
  if (!list.length) {
    box.replaceChildren(el('p', { class: 'empty' }, '해당하는 일정이 아직 없습니다.'));
    return;
  }
  const groups = new Map();
  for (const s of list) {
    const [y, m] = s.start.split('-');
    const key = `${y}년 ${+m}월`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  const out = [];
  for (const [label, items] of groups) {
    out.push(el('h3', { class: 'month' }, label));
    out.push(el('div', { class: 'list' }, items.map((s) => {
      const [, m, d] = s.start.split('-');
      const multi = s.end && s.end !== s.start;
      return el('button', {
        type: 'button', class: `row-btn sch-row${s.status === '취소' ? ' cancelled' : ''}`, onclick: () => openSchedule(s),
      },
      el('span', { class: 'sch-date' },
        el('span', { class: 'sch-day' }, `${+m}.${+d}`),
        el('span', { class: 'sch-wd' }, multi ? `${wd(s.start)}·${wd(s.end)}` : `${wd(s.start)}요일`)),
      el('span', { class: 'sch-main' },
        el('span', { class: `sch-type t-${s.type}` }, s.type),
        el('span', { class: 'sch-title' }, s.title),
        el('span', { class: 'sch-place' }, [s.place, s.time].filter(Boolean).join(' · '))),
      // '확정'·'확인 중'은 카드에 표시하지 않음(팝업에서 확인). 바뀐 일정만 눈에 띄게.
      s.status === '변경' || s.status === '취소' ? el('span', { class: `badge ${statusClass(s.status)}` }, s.status) : null);
    })));
  }
  box.replaceChildren(...out);
}

// ---------- 콘서트 ----------
function concertStatus(c, today) {
  return (c.end || c.start) < today ? '종료' : c.status;
}

function openConcert(c) {
  const today = todayKST();
  const body = [
    facts([
      ['날짜', `${ymdDots(c.start)}(${wd(c.start)})${c.end && c.end !== c.start ? ` – ${+c.end.split('-')[2]}(${wd(c.end)})` : ''}`],
      ['시간', c.time || '확인 중'],
      ['장소', c.venue || '확인 중'],
      ['예매', [concertStatus(c, today), c.limit].filter(Boolean).join(' · ')],
    ]),
  ];
  if (c.prices && c.prices.length) {
    body.push(el('table', { class: 'price-table' },
      el('caption', { class: 'note', style: 'text-align:left;padding-bottom:6px' }, '좌석별 가격'),
      el('tbody', {}, c.prices.map((p) => el('tr', {}, el('th', { scope: 'row' }, p.seat), el('td', {}, p.price))))));
  }
  body.push(el('p', { class: 'note' }, '가격·좌석은 예매처 공지가 기준입니다. 비공식 재판매 티켓에 주의하세요.'));
  if (c.links && c.links.length) body.push(el('div', { class: 'btns' }, c.links.map((l, i) => extLink(l.url, i === 0 ? 'btn' : 'btn-line', l.label))));
  if (c.guide) body.push(venueGuide(c));
  const title = `${state.tour ? state.tour.replace(/^\S+\s+/, '') + ' ' : ''}${c.city}`;
  body.push(shareButton(`[박서진 콘서트] ${title}\n${dayRange(c.start, c.end)}${c.time ? ' ' + c.time : ''}${c.venue ? ' · ' + c.venue : ''}\n예매·가는 길·주차 안내 ${shareUrl('con', c.id)}`));
  openDialog({ kicker: '콘서트 예매 정보', title, body });
}

// 공연장 가는 길·주차 (concerts.json 의 guide)
function venueGuide(c) {
  const g = c.guide;
  const list = (items) => el('ul', { class: 'guide-list' }, items.map((x) => el('li', {}, x)));
  const map = `https://map.naver.com/p/search/${encodeURIComponent(g.mapQuery || c.venue)}`;
  return el('div', { class: 'guide' },
    el('h3', { class: 'guide-h' }, '공연장 가는 길'),
    g.address ? el('p', { class: 'guide-addr' }, g.address) : null,
    g.transit && g.transit.length ? [el('h4', {}, '대중교통'), list(g.transit)] : null,
    g.parking && g.parking.length ? [el('h4', {}, '주차'), list(g.parking)] : null,
    g.tip ? el('p', { class: 'guide-tip' }, g.tip) : null,
    el('div', { class: 'btns' },
      extLink(map, 'btn-line', '네이버 지도'),
      (g.sources || []).map((src) => extLink(src.url, 'btn-line', src.label))),
    el('p', { class: 'note' }, `공연장 공식 안내 기준${g.checked ? ` · 마지막 확인 ${md(g.checked)}` : ''}. 공연 당일 운영은 바뀔 수 있습니다.`));
}

function renderConcerts(summary = false) {
  const today = todayKST();
  if (state.tour) document.getElementById('con-tour').textContent = `${state.tour} · 예매는 반드시 공식 예매처에서 하세요.`;
  const box = document.getElementById('con-list');
  const items = summary ? upcoming(state.concerts, today).slice(0, 1) : [...state.concerts].sort((a, b) => a.start.localeCompare(b.start));
  if (!items.length) { box.replaceChildren(el('p', { class: 'empty' }, '예매 중인 콘서트가 아직 없습니다.')); return; }
  box.replaceChildren(...items.map((c) => {
    const st = concertStatus(c, today);
    return el('button', {
      type: 'button', class: `con-card${st === '종료' ? ' over' : ''}`, onclick: () => openConcert(c),
      'aria-label': `${c.city} 콘서트 ${st} · 자세히 보기`,
    },
      el('span', { class: 'con-top' },
        el('span', { class: 'con-city' }, c.city),
        el('span', { class: `badge ${statusClass(st)}` }, st)),
      el('span', { class: 'con-date' },
        el('span', { class: 'd-long' }, `${ymdDots(c.start)}(${wd(c.start)})${c.end && c.end !== c.start ? ` – ${+c.end.split('-')[2]}(${wd(c.end)})` : ''}`),
        el('span', { class: 'd-short' }, `${+c.start.split('-')[1]}.${+c.start.split('-')[2]}(${wd(c.start)})${c.end && c.end !== c.start ? `–${+c.end.split('-')[2]}(${wd(c.end)})` : ''}`)),
      el('span', { class: 'con-venue' }, [c.venue || '공연장 확인 중', c.time].filter(Boolean).join(' · ')));
  }));
}

// ---------- 기사 ----------
function openNews(c) {
  openDialog({
    kicker: c.articles.length > 1 ? `같은 소식 ${c.articles.length}건` : '기사',
    title: c.title,
    body: [
      ...c.articles.map((a) => extLink(a.url, 'art-link',
        el('span', { class: 'art-title' }, a.title),
        el('span', { class: 'art-foot' },
          el('span', { class: 'art-meta' }, `${a.outlet || '언론사'} · ${shortDate(a.published)}`),
          el('span', { class: 'art-go' }, '원문 보기 ↗')))),
      el('p', { class: 'note' }, '기사 본문은 각 언론사 사이트에서 읽을 수 있습니다.'),
    ],
  });
}

function renderNews() {
  const box = document.getElementById('news-list');
  const list = state.news.filter((c) => !c.needsReview);
  if (!list.length) { box.replaceChildren(el('p', { class: 'empty' }, '새 기사를 모으는 중입니다.')); return; }
  box.replaceChildren(...list.slice(0, state.newsShown).map((c) =>
    el('button', { type: 'button', class: 'row-btn news-btn', onclick: () => openNews(c) },
      el('span', { class: 'news-title' }, c.title),
      el('span', { class: 'news-meta' },
        el('span', {}, c.customTitle
          ? `여러 언론사 · 최근 ${shortDate(c.latest || c.published)}`
          : `${c.outlet || '언론사'} · ${shortDate(c.latest || c.published)}`),
        c.articles.length > 1 ? el('span', { class: 'pill' }, `같은 소식 ${c.articles.length}건`) : null))));
  const more = document.getElementById('news-more');
  if (more) more.hidden = list.length <= state.newsShown;
}
document.getElementById('news-more')?.addEventListener('click', () => { state.newsShown += NEWS_STEP; renderNews(); });

// ---------- 영상 ----------
function renderVideoFilter() {
  const box = document.getElementById('vid-filter');
  box.replaceChildren(...[['all', '전체'], ['video', '일반 영상'], ['short', '쇼츠']].map(([key, label]) =>
    el('button', {
      type: 'button', class: 'chip', 'aria-pressed': String(state.vidFilter === key),
      onclick: () => { state.vidFilter = key; state.vidShown = VIDEO_STEP; renderVideoFilter(); renderVideos(); },
    }, label)));
}

function renderVideos() {
  // 운영자 채널(owner)의 최신 영상 OWNER_PIN개만 맨 앞에, 나머지는 모두 최신순으로 섞어서
  const all = state.videos.filter((v) => state.vidFilter === 'all' || (state.vidFilter === 'short') === !!v.isShort);
  const pinned = all.filter((v) => v.owner).slice(0, OWNER_PIN);
  const list = [...pinned, ...all.filter((v) => !pinned.includes(v))];
  const box = document.getElementById('vid-list');
  if (!list.length) { box.replaceChildren(el('p', { class: 'empty' }, '새 영상을 모으는 중입니다.')); return; }
  box.replaceChildren(...list.slice(0, state.vidShown).map((v) => {
    const card = extLink(v.url, 'vid',
      el('span', { class: 'vid-thumb' },
        el('img', { src: `https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/mqdefault.jpg`, alt: '', loading: 'lazy', width: '320', height: '180' }),
        el('span', { class: 'vid-kind' }, v.isShort ? '쇼츠' : '영상')),
      el('span', { class: 'vid-body' },
        el('span', { class: 'vid-title' }, v.title),
        el('span', { class: 'vid-meta' }, `${v.channel}${v.official ? ' (공식)' : ''} · ${shortDate(v.published)}`)));
    // 그냥 누르면 사이트 안에서 재생. Ctrl·가운데 클릭 등은 원래대로 새 탭.
    card.addEventListener('click', (e) => {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (!/^[\w-]{11}$/.test(v.id || '')) return;
      e.preventDefault();
      openVideo(v);
    });
    return card;
  }));
  const more = document.getElementById('vid-more');
  if (more) more.hidden = list.length <= state.vidShown;
}
function openVideo(v) {
  dlg.classList.add('is-video');
  const src = `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0&playsinline=1`;
  openDialog({
    kicker: `${v.channel}${v.official ? ' (공식)' : ''} · ${shortDate(v.published)}`,
    title: v.title,
    body: [
      el('div', { class: `vid-player${v.isShort ? ' short' : ''}` },
        el('iframe', {
          src, title: v.title, loading: 'eager', allowfullscreen: true,
          allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
          referrerpolicy: 'strict-origin-when-cross-origin',
        })),
      el('p', { class: 'note' }, '재생이 안 되면 ', extLink(v.url, '', '유튜브에서 보기 ↗'), ' (게시자가 다른 사이트 재생을 막아 둔 영상일 수 있습니다)'),
    ],
  });
}
// 창을 닫으면 영상을 멈춘다 (iframe 제거)
dlg.addEventListener('close', () => {
  document.querySelectorAll('#dlg-body iframe').forEach((f) => f.remove());
  dlg.classList.remove('is-video');
});
document.getElementById('vid-more')?.addEventListener('click', () => { state.vidShown += VIDEO_STEP; renderVideos(); });

// ---------- 투표 ----------
// 앱에서 하는 투표: 휴대폰 종류에 맞는 앱 설치·열기 링크
const PHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  ? 'ios' : /Android/i.test(navigator.userAgent) ? 'android' : 'pc';

function appButtons(apps) {
  return el('div', { class: 'vote-apps' }, apps.map((a) => {
    const links = PHONE === 'ios' ? [[a.ios, '']] : PHONE === 'android' ? [[a.android, '']] : [[a.android, ' · 안드로이드'], [a.ios, ' · 아이폰']];
    return el('div', { class: 'vote-app' },
      el('span', { class: 'vote-app-name' }, a.name),
      el('span', { class: 'vote-app-btns' }, links.filter(([u]) => u).map(([u, l]) => extLink(u, 'btn', `앱 받기·열기${l} ↗`))));
  }));
}

function openVote(v, dl) {
  const body = [];
  if (v.apps && v.apps.length) {
    body.push(el('h3', { class: 'vote-step-h' }, '어디서 투표하나요?'));
    if (v.appsNote) body.push(el('p', { class: 'vote-apps-note' }, v.appsNote));
    body.push(appButtons(v.apps));
  }
  if (v.steps && v.steps.length) {
    body.push(el('h3', { class: 'vote-step-h' }, '투표 순서'));
    body.push(el('ol', { class: 'vote-steps' }, v.steps.map((x) => el('li', {}, x))));
  }
  body.push(facts([
    ['마감', dl ? SJVote.deadlineLabel(dl) + (v.weekly ? ' (매주)' : '') : ''],
    ['횟수', v.perDay],
    ['방법', v.apps ? '' : v.howto],
    ['혜택', v.reward],
    ['지난 결과', v.result],
  ]));
  const links = (v.sources || []).filter((s) => s.url !== v.url).map((s) => extLink(s.url, 'btn-line', s.label));
  body.push(el('div', { class: 'btns' }, v.url ? extLink(v.url, 'btn', '투표하러 가기 ↗') : null, links));
  body.push(el('p', { class: 'note' }, `${v.checked ? `마지막 확인 ${md(v.checked)} · ` : ''}투표 방법과 기간은 주최 측 공지가 기준입니다. 앱마다 가입·투표 횟수 규칙이 다릅니다.`));
  const where = v.apps && v.apps.length ? ` · ${v.apps.map((a) => a.name).join('·')} 앱` : '';
  body.push(shareButton(`[박서진 투표] ${v.title}\n${dl ? SJVote.deadlineLabel(dl) + ' 마감' : ''}${where}\n투표 방법 보기 ${shareUrl('vote', v.id)}`));
  openDialog({ kicker: `투표 · ${v.host || ''}`, title: v.title, body });
}

function renderVotes(summary = false) {
  const sec = document.getElementById('vote');
  const nav = document.getElementById('nav-vote');
  if (!sec) return;
  if (typeof SJVote === 'undefined') { sec.hidden = true; return; }
  const now = new Date();
  const list = state.votes
    .map((v) => ({ v, dl: SJVote.nextDeadline(v, now) }))
    .filter((x) => x.dl && (x.v.url || (x.v.apps && x.v.apps.length)))
    .sort((a, b) => a.dl - b.dl);
  sec.hidden = !list.length && sectionPage !== 'vote' && !summary && !document.body?.classList?.contains('home-dashboard');
  if (nav) nav.hidden = !list.length;
  if (!list.length) {
    document.getElementById('vote-list').replaceChildren(el('p', { class: 'empty' }, '현재 진행 중인 투표가 없습니다. 새 투표가 확인되면 안내하겠습니다.'));
    return;
  }
  document.getElementById('vote-list').replaceChildren(...list.map(({ v, dl }) => {
    const r = SJVote.remaining(dl, now);
    return el('div', { class: 'vote-card' },
      el('div', { class: 'vote-top' },
        el('span', { class: `vote-left${r.urgent ? ' urgent' : ''}` }, `⏰ ${r.text}`),
        v.host ? el('span', { class: 'vote-host' }, v.host) : null),
      el('div', { class: 'vote-title' }, v.title),
      el('div', { class: 'vote-meta' }, [SJVote.deadlineLabel(dl) + ' 마감', v.perDay].filter(Boolean).join(' · ')),
      v.apps ? el('div', { class: 'vote-result' }, `${v.apps.map((a) => a.name).join(' · ')} 앱에서 투표`) : null,
      v.result ? el('div', { class: 'vote-result' }, `${v.resultLabel || '지난 결과'}: ${v.result}`) : null,
      v.apps
        ? el('div', { class: 'btns' },
          el('button', { type: 'button', class: 'btn btn-vote', onclick: () => openVote(v, dl) }, '투표하는 방법 보기'))
        : el('div', { class: 'btns' },
          extLink(v.url, 'btn btn-vote', '투표하러 가기 ↗'),
          el('button', { type: 'button', class: 'btn-line btn-vote-more', onclick: () => openVote(v, dl) }, '방법·혜택')));
  }));
}
setInterval(() => { if (state.votes.length) renderVotes(); }, 60000);

// ---------- 노래방 번호 ----------
function renderKaraoke(data, full = sectionPage === 'karaoke') {
  const songs = (data.songs || []).filter((s) => s.title && (s.tj || s.ky));
  const sec = document.getElementById('karaoke');
  const nav = document.getElementById('nav-karaoke');
  if (!songs.length) {
    sec.hidden = sectionPage !== 'karaoke';
    if (nav) nav.hidden = true;
    document.getElementById('kara-desc').textContent = '현재 확인된 노래방 번호가 없습니다.';
    document.getElementById('kara-list').replaceChildren(el('p', { class: 'empty' }, '곡 정보를 확인 중입니다.'));
    return;
  }
  sec.hidden = false; if (nav) nav.hidden = false;
  document.getElementById('kara-desc').textContent =
    `${songs.length}곡 · 태진(TJ)·금영(KY) 공식 검색 기준${data.checked ? ` · ${md(data.checked)} 확인` : ''}`;
  const STEP = 15;
  let shown = full ? songs.length : STEP;
  const input = el('input', { type: 'search', class: 'kara-search', placeholder: '곡 이름으로 찾기 (예: 꿀팁)', 'aria-label': '노래방 곡 찾기' });
  const table = el('div', {});
  const more = el('button', { type: 'button', class: 'more' }, '곡 더 보기');
  const key = (t) => String(t).replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
  const draw = () => {
    const q = key(input.value);
    const list = q ? songs.filter((s) => key(s.title).includes(q)) : songs;
    const rows = q ? list : list.slice(0, shown);
    table.replaceChildren(list.length
      ? el('table', { class: 'kara-table' },
        el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, '곡'), el('th', { scope: 'col' }, '태진'), el('th', { scope: 'col' }, '금영'))),
        el('tbody', {}, rows.map((s) => el('tr', {},
          el('th', { scope: 'row' }, s.title, s.note ? el('span', { class: 'kara-note' }, s.note) : null),
          el('td', {}, s.tj || '—'), el('td', {}, s.ky || '—')))))
      : el('p', { class: 'empty' }, '찾는 곡이 없습니다.'));
    more.hidden = !!q || list.length <= shown;
  };
  input.addEventListener('input', draw);
  more.addEventListener('click', () => { shown += STEP * 2; draw(); });
  document.getElementById('kara-list').replaceChildren(input, table, more);
  draw();
}

// ---------- 시작 ----------
// 화면 그리기는 두 곳에서 쓴다.
// 1) 방문자 브라우저: data/*.json을 받아 그린다(아래 start).
// 2) 업데이트 작업(scripts/render.mjs): 같은 코드로 미리 그려 index.html에 넣는다.
//    그래서 첫 화면이 처음부터 채워져 있고, 브라우저가 다시 그려도 화면이 밀리지 않는다.
function applyData({ schedule, concerts, news, videos, meta, performances }) {
  state.schedule = ((schedule && schedule.items) || []).filter((s) => s.start);
  state.concerts = ((concerts && concerts.items) || []).filter((c) => c.start);
  state.tour = (concerts && concerts.tour) || '';
  state.news = (news && news.clusters) || [];
  state.videos = (videos && videos.videos) || [];
  state.meta = meta || {};
  state.performances = (performances && performances.items) || [];
}

function renderUpdated() {
  const up = document.getElementById('updated');
  if (state.meta.updatedAt) {
    const d = new Date(new Date(state.meta.updatedAt).getTime() + 9 * 3600000);
    up.textContent = `기사·영상 마지막 업데이트: ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  } else {
    up.textContent = '기사·영상은 매일 자동으로 업데이트됩니다.';
  }
}

function renderAll() {
  renderUpdated();
  renderNext();
  renderScheduleFilter();
  renderSchedule();
  renderConcerts();
  renderNews();
  renderVideoFilter();
  renderVideos();
}

// 홈은 기능별 요약만 보여 주며, 전체 목록은 주제별 페이지에서 확인한다.
function renderHome() {
  state.newsShown = 3;
  state.vidShown = 2;
  renderUpdated();
  renderNext(true);
  renderConcerts(true);
  renderNews();
  renderVideos();
  renderVotes(true);
  renderPerformancePreview();
}
function renderPerformancePreview() {
  const box = document.getElementById('performance-preview');
  const items = [...state.performances].filter(e => e.date && e.id && e.title && e.videos?.length)
    .sort((a,b) => b.date.localeCompare(a.date)).slice(0,2);
  box.replaceChildren(...(items.length ? items.map(e => el('a', {
    class: 'row-btn home-performance', href: '/performances/#' + encodeURIComponent(e.id)
  }, el('span', {class:'sch-date'}, el('span', {class:'sch-day'}, e.date.slice(5).replace('-', '.')), el('span', {class:'sch-wd'}, wd(e.date)+'요일')),
     el('span', {class:'sch-main'}, el('span', {class:'sch-title'},e.title), el('span',{class:'sch-place'},[e.place,'영상 '+e.videos.length+'개'].filter(Boolean).join(' · '))), el('span', {'aria-hidden':'true'}, '›'))) :
    [el('p',{class:'empty'},'공연 직캠을 모으는 중입니다.')]));
}

// 검색으로 바로 들어온 페이지는 해당 자료만 읽고, 실패 시 미리 그린 내용을 유지한다.
async function startSection() {
  const source = { schedule: 'schedule', concert: 'concerts', news: 'news', video: 'videos', vote: 'votes', karaoke: 'karaoke' }[sectionPage];
  if (!source) return;
  const data = await load('/data/' + source + '.json', null);
  if (!data) return;
  if (sectionPage === 'karaoke') { renderKaraoke(data); return; }
  if (sectionPage === 'vote') { state.votes = data.items || []; renderVotes(); openFromHash(); return; }
  applyData({ [source]: data, ...(sectionPage === 'schedule' ? { concerts: await load('/data/concerts.json', null) } : {}) });
  if (sectionPage === 'schedule') { renderScheduleFilter(); renderSchedule(); }
  if (sectionPage === 'concert') renderConcerts();
  if (sectionPage === 'news') renderNews();
  if (sectionPage === 'video') { renderVideoFilter(); renderVideos(); }
  openFromHash();
}
async function start() {
  if (sectionPage) return startSection();
  const [schedule, concerts, news, videos, meta, votes, performances] = await Promise.all([
    load('/data/schedule.json', null), load('/data/concerts.json', null),
    load('/data/news.json', null), load('/data/videos.json', null),
    load('/data/meta.json', null), load('/data/votes.json', null), load('/data/performances.json', null),
  ]);
  // 이전 공유 링크의 팝업도 계속 열 수 있도록 전체 일정·콘서트·투표 자료를 보유한다.
  applyData({ schedule, concerts, news, videos, meta, performances });
  if (votes) state.votes = votes.items || [];
  // 자료 일부가 실패하면 서버에서 미리 그린 정상 목록을 보존한다.
  if (meta) renderUpdated();
  if (schedule) renderNext(true);
  if (concerts) renderConcerts(true);
  if (news) { state.newsShown = 3; renderNews(); }
  if (videos) { state.vidShown = 2; renderVideos(); }
  if (votes) renderVotes(true);
  if (performances) renderPerformancePreview();
  if (location.hash === '#karaoke') { location.replace('/karaoke/'); return; }
  openFromHash();
}

const shareSite = document.getElementById('share-site');
if (shareSite) shareSite.addEventListener('click', () => shareText(`박서진 일정·투표·콘서트·노래방 번호를 한곳에 모은 팬 사이트 '서진나루'\n${SITE}`));

if (globalThis.SJ_SSR) globalThis.SJ_SSR.app = { state, applyData, renderAll, renderHome, renderKaraoke, renderVotes };
else start();
