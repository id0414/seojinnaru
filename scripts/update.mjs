// 매일 실행하는 수집 작업
//   node scripts/update.mjs            기사·영상을 새로 받아 data/ 아래 파일을 고친다.
//   node scripts/update.mjs --rebuild  새로 받지 않고, config/news-overrides.json 판단만 반영해 기사 묶음을 다시 만든다.
// 한쪽이 실패해도 기존 자료는 지우지 않는다.
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readJson, writeJson } from './lib.mjs';
import { collectVideos, mergeVideos, markOwner } from './videos.mjs';
import { collectNews, mergeArticles, buildClusters } from './news.mjs';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const p = (...parts) => join(root, ...parts);
const rebuildOnly = process.argv.includes('--rebuild');

const channels = (await readJson(p('config/channels.json'), { channels: [] })).channels;
const newsConfig = await readJson(p('config/news.json'));
const overrides = await readJson(p('config/news-overrides.json'), {});

const errors = [];
const now = new Date();
let videosFetched = 0;
let articlesFetched = 0;

let videos = (await readJson(p('data/videos.json'), { videos: [] })).videos;
let articles = (await readJson(p('data/news-articles.json'), { articles: [] })).articles;

if (!rebuildOnly) {
  const v = await collectVideos(channels);
  errors.push(...v.errors);
  videosFetched = v.videos.length;
  videos = markOwner(mergeVideos(videos, v.videos), channels);
  await writeJson(p('data/videos.json'), { videos });

  const n = await collectNews(newsConfig);
  errors.push(...n.errors);
  articlesFetched = n.articles.length;
  articles = mergeArticles(articles, n.articles, newsConfig, now.getTime());
  await writeJson(p('data/news-articles.json'), { articles });
}

const clusters = buildClusters(articles, newsConfig, overrides);
await writeJson(p('data/news.json'), { clusters });

if (!rebuildOnly) {
  const meta = await readJson(p('data/meta.json'), {});
  await writeJson(p('data/meta.json'), {
    ...meta,
    updatedAt: now.toISOString(),
    lastRun: { videosFetched, articlesFetched, errors },
  });
}

// 첫 화면 미리 그리기 (실패해도 자료 업데이트는 그대로 진행)
try {
  const { renderIndex } = await import('./render.mjs');
  const r = await renderIndex();
  console.log(`첫 화면 미리 그리기: ${r.changed ? '완료' : '바뀐 것 없음'} (${r.summary})`);
} catch (e) {
  console.log(`첫 화면 미리 그리기 실패(자료는 정상 저장됨): ${e.message}`);
}

const review = clusters.filter((c) => c.needsReview);
console.log(`${rebuildOnly ? '[묶음만 다시 만듦] ' : ''}영상 ${videos.length}개 (이번에 받은 것 ${videosFetched}), 기사 ${articles.length}건 → 묶음 ${clusters.length}개, 확인 필요 ${review.length}개`);
for (const c of review) console.log(`  확인 필요: ${c.title} (${c.outlet}) ${c.url}`);
if (errors.length) {
  console.log('실패한 항목:\n- ' + errors.join('\n- '));
  if (!rebuildOnly && !videosFetched && !articlesFetched) process.exitCode = 1;
}
