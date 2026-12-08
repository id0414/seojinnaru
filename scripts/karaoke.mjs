// 노래방 번호 모으기: 태진(tjmedia.com)·금영(kysing.kr) 공식 검색에서 가수 '박서진' 곡을 받아 data/karaoke.json 을 만든다.
//   node scripts/karaoke.mjs
// 곡 설명·빼야 할 곡은 config/karaoke.json 에서 고친다.
// 받기에 실패하거나 곡 수가 크게 줄면 기존 파일을 그대로 둔다.
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { fetchText, readJson, writeJson, decodeEntities, todayKST } from './lib.mjs';

const SINGER = '박서진';
const Q = encodeURIComponent(SINGER);

export function htmlLines(html) {
  return decodeEntities(String(html)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]+>/g, '\n'))
    .replace(/[​﻿]/g, '')
    .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

// 태진: '곡번호' 다음 줄부터 번호, 제목, 가수
export function parseTj(lines) {
  const out = [];
  for (let i = 0; i + 3 < lines.length; i++) {
    if (lines[i] !== '곡번호' || !/^\d{4,6}$/.test(lines[i + 1])) continue;
    let [title, singer] = [lines[i + 2], lines[i + 3]];
    let note = '';
    // 줄 모양이 어긋난 경우: 'MV' 표시, '60이상 반주기 전용곡' 표시가 제목 자리에 끼어 있다
    if (title === 'MV') [title, singer] = [singer, SINGER];
    else if (title === '60이상 반주기 전용곡') [title, singer, note] = [singer, SINGER, '태진은 일부 최신 기종에서만'];
    out.push({ no: lines[i + 1], title, singer, note });
  }
  return out;
}

// 금영: 번호, 제목, 가수, '닫기'(가사 창 버튼)
export function parseKy(lines) {
  const out = [];
  for (let i = 0; i + 3 < lines.length; i++) {
    if (/^\d{4,6}$/.test(lines[i]) && lines[i + 3] === '닫기') out.push({ no: lines[i], title: lines[i + 1], singer: lines[i + 2], note: '' });
  }
  return out;
}

// 같은 곡 찾기용: 괄호 속 설명(Dance ver. 는 남김)·따옴표·연도·띄어쓰기·문장부호를 뺀다
export function songKey(title) {
  return String(title)
    .replace(/\((?![Dd]ance)[^)]*\)|"[^"]*"|\b20\d\d\b/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .toLowerCase();
}

function displayTitle(title) {
  return String(title).replace(/\s*\((?![Dd]ance)[^)]*\)/g, '').replace(/"/g, '').replace(/\s+/g, ' ').trim();
}

// 두 회사 목록을 곡마다 하나로 합친다. 금영 표기가 띄어쓰기가 바른 편이라 제목은 금영 것을 먼저 쓴다.
export function mergeSongs(tj, ky, config = {}) {
  const notes = config.notes || {};
  const extraSingers = config.alsoInclude || []; // 가수 칸에 박서진이 없어도 넣을 곡 (함께 부른 곡 등)
  const exclude = new Set((config.exclude || []).map(String));
  const songs = new Map();
  const add = (brand, s) => {
    if (exclude.has(`${brand}:${s.no}`)) return;
    const k = songKey(s.title);
    if (!s.singer.includes(SINGER) && !extraSingers.some((t) => songKey(t) === k)) return;
    const cur = songs.get(k) || { title: '', tj: [], ky: [], notes: new Set() };
    if (brand === 'ky' || !cur.title) cur.title = displayTitle(s.title);
    if (!cur[brand].includes(s.no)) cur[brand].push(s.no);
    if (s.note) cur.notes.add(s.note);
    songs.set(k, cur);
  };
  tj.forEach((s) => add('tj', s));
  ky.forEach((s) => add('ky', s));
  return [...songs.entries()].map(([k, s]) => {
    const fixed = Object.entries(notes).find(([t]) => songKey(t) === k);
    const note = [fixed ? fixed[1] : '', ...s.notes].filter(Boolean).join(' · ');
    return { title: s.title, tj: s.tj.join(' / '), ky: s.ky.join(' / '), note };
  }).sort((a, b) => a.title.localeCompare(b.title, 'ko'));
}

async function collectPages(makeUrl, parse, maxPages) {
  const all = [];
  for (let page = 1; page <= maxPages; page++) {
    const rows = parse(htmlLines(await fetchText(makeUrl(page))));
    const fresh = rows.filter((r) => !all.some((a) => a.no === r.no));
    if (!fresh.length) break;
    all.push(...fresh);
  }
  return all;
}

// 직접 실행했을 때만 받기
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(fileURLToPath(import.meta.url), '..', '..');
  const file = join(root, 'data/karaoke.json');
  const config = await readJson(join(root, 'config/karaoke.json'), {});
  const old = await readJson(file, { songs: [] });
  const errors = [];
  let tj = [], ky = [];
  try {
    tj = await collectPages((p) => `https://www.tjmedia.com/song/accompaniment_search?nationType=&strType=2&searchTxt=${Q}&pageNo=${p}&pageRowCnt=100`, parseTj, 5);
  } catch (e) { errors.push(`태진: ${e.message}`); }
  try {
    ky = await collectPages((p) => `https://kysing.kr/search/?category=7&keyword=${Q}&s_page=${p}`, parseKy, 10);
  } catch (e) { errors.push(`금영: ${e.message}`); }

  const songs = mergeSongs(tj, ky, config);
  const oldCount = (old.songs || []).length;
  if (errors.length || !tj.length || !ky.length || songs.length < oldCount * 0.8) {
    console.log(`노래방 번호: 기존 파일 유지 (태진 ${tj.length}건, 금영 ${ky.length}건, 합친 곡 ${songs.length} / 기존 ${oldCount})`);
    if (errors.length) console.log('실패한 항목:\n- ' + errors.join('\n- '));
    process.exitCode = errors.length ? 1 : 0;
  } else {
    const before = new Set((old.songs || []).map((s) => `${s.title}|${s.tj}|${s.ky}`));
    const added = songs.filter((s) => !before.has(`${s.title}|${s.tj}|${s.ky}`));
    const changed = added.length || songs.length !== oldCount;
    await writeJson(file, {
      _설명: old._설명 || '노래방 번호. scripts/karaoke.mjs 가 태진·금영 공식 검색에서 받아 만든다. 곡 설명·제외할 곡은 config/karaoke.json.',
      checked: changed || !old.checked ? todayKST() : old.checked,
      songs,
    });
    console.log(`노래방 번호: ${songs.length}곡 (태진 ${tj.length}건, 금영 ${ky.length}건)${added.length ? ` · 새로 바뀐 곡: ${added.map((s) => s.title).join(', ')}` : ' · 바뀐 곡 없음'}`);
  }
}
