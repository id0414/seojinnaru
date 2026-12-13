// 등록한 유튜브 채널의 새 영상을 모아 data/videos.json에 쌓는다.
import { fetchText, parseYoutubeFeed } from './lib.mjs';

export function mergeVideos(existing, incoming, { max = 300 } = {}) {
  const byId = new Map(existing.map((v) => [v.id, v]));
  for (const v of incoming) byId.set(v.id, { ...byId.get(v.id), ...v });
  return [...byId.values()]
    .sort((a, b) => (b.published || '').localeCompare(a.published || ''))
    .slice(0, max);
}

// 운영자 채널(config의 owner: true) 영상에 owner 표시를 붙인다. 설정을 바꾸면 기존 영상에도 바로 반영된다.
export function markOwner(videos, channels) {
  const owners = new Set(channels.filter((c) => c.owner).map((c) => c.channelId));
  return videos.map((v) => {
    const { owner, ...rest } = v;
    return owners.has(v.channelId) ? { ...rest, owner: true } : rest;
  });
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
