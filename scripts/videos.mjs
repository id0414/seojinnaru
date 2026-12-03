// 등록한 유튜브 채널의 새 영상을 모아 data/videos.json에 쌓는다.
import { fetchText, parseYoutubeFeed } from './lib.mjs';

export function mergeVideos(existing, incoming, { max = 300 } = {}) {
  const byId = new Map(existing.map((v) => [v.id, v]));
  for (const v of incoming) byId.set(v.id, { ...byId.get(v.id), ...v });
  return [...byId.values()]
    .sort((a, b) => (b.published || '').localeCompare(a.published || ''))
    .slice(0, max);
}

export async function collectVideos(channels, { fetcher = fetchText } = {}) {
  const videos = [];
  const errors = [];
  for (const ch of channels) {
    try {
      const xml = await fetcher(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch.channelId}`);
      for (const v of parseYoutubeFeed(xml)) {
        videos.push({ ...v, channel: ch.name, handle: ch.handle, official: !!ch.official });
      }
    } catch (err) {
      errors.push(`${ch.name}: ${err.message}`);
    }
  }
  return { videos, errors };
}
