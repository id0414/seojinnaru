// 투표 마감 계산 도우미. 불러오면 globalThis.SJVote 에 붙는다 (브라우저·테스트 공통).
// 시간은 모두 한국 시간 기준.
(function (root) {
  'use strict';
  const KST = 9 * 3600000;
  const HOUR = 3600000;

  // 다음 마감 시각 (Date). 끝난 투표면 null.
  //   end: '2026-12-23T23:59'   → 그 시각 한 번
  //   weekly: { weekday: 4, time: '15:00' } → 매주 그 요일·시각 (0=일 … 6=토)
  function nextDeadline(v, now = new Date()) {
    if (v.weekly) {
      const [h, m] = String(v.weekly.time || '00:00').split(':').map(Number);
      const k = new Date(now.getTime() + KST); // 한국 시간을 UTC 칸에 담아 계산
      const cand = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate(), h, m) - KST;
      let days = (v.weekly.weekday - k.getUTCDay() + 7) % 7;
      let t = cand + days * 24 * HOUR;
      if (t <= now.getTime()) t += 7 * 24 * HOUR;
      if (v.until && t > Date.parse(v.until + '+09:00')) return null;
      return new Date(t);
    }
    if (v.end) {
      // '2026-12-23' 은 그날 밤 11:59, '2026-12-23T18:00' 은 그 시각
      const t = Date.parse(v.end.length <= 10 ? `${v.end}T23:59:00+09:00` : `${v.end}:00+09:00`);
      return t > now.getTime() ? new Date(t) : null;
    }
    return null;
  }

  // '마감 2일 3시간 전' 같은 글자와 급함 정도
  function remaining(deadline, now = new Date()) {
    const ms = deadline.getTime() - now.getTime();
    const h = Math.floor(ms / HOUR);
    const d = Math.floor(h / 24);
    const kNow = new Date(now.getTime() + KST), kEnd = new Date(deadline.getTime() + KST);
    const sameDay = kNow.toISOString().slice(0, 10) === kEnd.toISOString().slice(0, 10);
    if (sameDay) return { text: h >= 1 ? `오늘 마감 · ${h}시간 남음` : `곧 마감 · ${Math.max(1, Math.ceil(ms / 60000))}분 남음`, urgent: true };
    if (d < 1) return { text: `내일 마감 · ${h}시간 남음`, urgent: true };
    return { text: `마감까지 ${d}일 ${h % 24}시간`, urgent: d < 2 };
  }

  // 마감 시각을 '12월 10일(목) 오후 3:00' 처럼
  function deadlineLabel(deadline) {
    const k = new Date(deadline.getTime() + KST);
    const wd = '일월화수목금토'[k.getUTCDay()];
    let h = k.getUTCHours();
    const ap = h < 12 ? '오전' : '오후';
    h = h % 12 || 12;
    return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일(${wd}) ${ap} ${h}:${String(k.getUTCMinutes()).padStart(2, '0')}`;
  }

  root.SJVote = { nextDeadline, remaining, deadlineLabel };
})(globalThis);
