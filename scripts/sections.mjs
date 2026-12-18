// 검색용 주제별 페이지. 메인의 실제 표시 내용과 같은 자료를 사용한다.
// 생성된 페이지는 직접 수정하지 않고 render.mjs에서 다시 만든다.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const SECTION_PAGES = [
  { path: 'schedule', id: 'schedule', name: '활동 일정', title: '박서진 행사·방송 일정', description: '박서진의 다가오는 행사, 방송 출연과 콘서트 일정을 날짜별로 확인하세요. 시간과 장소, 출처를 함께 안내합니다.' },
  { path: 'concerts', id: 'concert', name: '콘서트 예매', title: '박서진 콘서트 일정·예매', description: '박서진 전국투어 콘서트 일정, 공식 예매처, 공연장 위치와 교통·주차 안내를 확인하세요.' },
  { path: 'vote', id: 'vote', name: '투표', title: '박서진 투표 방법·마감 시간', description: '진행 중인 박서진 팬 투표의 참여 방법과 마감 시간, 투표 링크를 안내합니다.' },
  { path: 'karaoke', id: 'karaoke', name: '노래방 번호', title: '박서진 노래방 번호 (태진·금영)', description: '박서진 노래의 태진(TJ)·금영(KY) 노래방 곡 번호를 제목으로 검색하고 확인하세요.' },
  { path: 'news', id: 'news', name: '최신 소식', title: '박서진 최신 기사·소식', description: '박서진 관련 최신 기사와 소식을 한곳에서 확인하고 언론사 원문으로 이동하세요.' },
  { path: 'videos', id: 'video', name: '새 영상', title: '박서진 최신 유튜브 영상·쇼츠', description: '박서진 관련 유튜브 일반 영상과 쇼츠를 모아보세요. 공연별 직캠도 확인할 수 있습니다.' },
];
const SITE = 'https://jinnaru.com/';
const navItems = [...SECTION_PAGES, { path: 'performances', name: '공연 직캠' }];

// 모든 개별 페이지에서 동일한 상단 메뉴를 쓴다.
export function makeSectionHeader(currentPath) {
  return '<header class="top"><div class="wrap top-in"><a class="brand" href="/" aria-label="서진나루 홈"><img src="/assets/icon.svg" width="40" height="40" alt=""><span class="brand-name">서진나루</span></a><nav class="nav" aria-label="주제별 바로가기"><a href="/">홈으로</a>' +
    navItems.map((p) => '<a href="/' + p.path + '/"' + (p.path === currentPath ? ' aria-current="page"' : '') + '>' + p.name + '</a>').join('') + '</nav></div></header>';
}

export function makeSectionPage(home, page, locate, fullKaraoke, sectionSource = home) {
  const at = locate(sectionSource, page.id);
  let section = sectionSource.slice(at.openStart, at.closeStart + '</section>'.length);
  section = section.replace(/^<section[^>]+>/, (tag) => tag.replace(/\s+hidden(?=[\s>])/, ''));
  section = section.replace(/<h2 id="([^"]+)">[^<]*<\/h2>/, (_,id) => '<h1 id="' + id + '">' + page.title + '</h1>');
  section = section.replace(/<a class="section-link"[^>]*>[^<]*<\/a>/g, '');
  if (page.id === 'karaoke' && fullKaraoke) {
    const k = locate(section, 'kara-list');
    section = section.slice(0, k.openEnd) + fullKaraoke + section.slice(k.closeStart);
  }
  const title = page.title + ' · 서진나루';
  const url = SITE + page.path + '/';
  const header = makeSectionHeader(page.path);
  // 푸터와 팝업도 메인과 공유하여 통계 거부 기능과 기존 안내를 유지한다.
  const footer = home.slice(home.indexOf('<footer class="foot">')).replace(/<noscript>[\s\S]*?<\/noscript>/, '');
  return '<!doctype html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>' + title + '</title>\n<meta name="description" content="' + page.description + '">\n<link rel="canonical" href="' + url + '">\n' +
    '<meta property="og:type" content="website">\n<meta property="og:site_name" content="서진나루">\n<meta property="og:title" content="' + title + '">\n<meta property="og:description" content="' + page.description + '">\n<meta property="og:url" content="' + url + '">\n<meta property="og:image" content="' + SITE + 'assets/og.png">\n' +
    '<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48 64x64">\n<link rel="alternate" type="application/rss+xml" title="서진나루 RSS" href="/rss.xml">\n' +
    '<link rel="stylesheet" href="/assets/style.css">\n<script src="/assets/votes.js" defer></script>\n<script src="/assets/app.js" defer></script>\n<script src="/assets/analytics.js"></script>\n</head>\n' +
    '<body class="section-page" data-section-page="' + page.id + '">\n<a class="skip" href="#main">본문으로 건너뛰기</a>\n' + header +
    '\n<main id="main" class="wrap main"><p class="page-intro">' + page.description + '</p>\n' + section + '\n</main>\n' + footer;
}

export function makeSitemap() {
  const paths = ['', 'performances/', ...SECTION_PAGES.map((p) => p.path + '/')];
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    paths.map((path) => '  <url>\n    <loc>' + SITE + path + '</loc>\n    <changefreq>daily</changefreq>\n  </url>').join('\n') + '\n</urlset>\n';
}

export async function renderSections(root, home, locate, fullKaraoke, sectionSource) {
  let changed = false;
  const files = SECTION_PAGES.map((page) => [join(root, page.path, 'index.html'), makeSectionPage(home, page, locate, fullKaraoke, sectionSource)]);
  const archivePath = join(root, 'performances', 'index.html');
  const archive = await readFile(archivePath, 'utf8');
  const sharedStyle = home.match(/href="\/?(assets\/style\.css(?:\?v=[a-f0-9]+)?)"/)?.[1];
  const archivePage = archive
    .replace(/<header class="top">[\s\S]*?<\/header>/, makeSectionHeader('performances'))
    .replace(/<body(?: class="section-page")?>/, '<body class="section-page">');
  files.push([archivePath, sharedStyle ? archivePage.replace(/href="\/assets\/style\.css(?:\?v=[a-f0-9]+)?"/, 'href="/' + sharedStyle + '"') : archivePage]);
  files.push([join(root, 'sitemap.xml'), makeSitemap()]);
  for (const [path, content] of files) {
    if (await readFile(path, 'utf8').catch(() => '') === content) continue;
    await mkdir(join(path, '..'), { recursive: true });
    await writeFile(path, content);
    changed = true;
  }
  return changed;
}
