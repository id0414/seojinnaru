// 일정 한 건을 휴대폰 달력에 넣기 위한 도우미.
// 불러오면 globalThis.SJCal 에 붙는다 (브라우저·테스트 공통).
(function (root) {
  'use strict';

  // '오후 7:30', '오후 5시', '밤 10:35', '오전 11시 30분' → { h, m } (24시간제). 모르면 null.
  function parseKoTime(str) {
    if (!str) return null;
    const s = String(str).replace(/\s+/g, ' ').trim();
    const m = s.match(/(오전|오후|낮|저녁|밤|새벽|아침)?\s*(\d{1,2})\s*(?::\s*(\d{2})|시(?:\s*(\d{1,2})\s*분)?|시)/);
    if (!m) return null;
    let h = +m[2];
    const min = +(m[3] || m[4] || 0);
    const ap = m[1] || '';
    if (h > 24 || min > 59) return null;
    if (['오후', '저녁', '밤'].includes(ap) && h < 12) h += 12;
    else if (ap === '낮' && h < 6) h += 12;
    else if (['오전', '새벽', '아침'].includes(ap) && h === 12) h = 0;
    if (h === 24) h = 0;
    return { h, m: min };
  }

  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
  const utcStamp = (d) => `${ymd(d)}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
  function addDays(dateStr, n) {
    const d = new Date(dateStr + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d;
  }

  // 일정 → 달력용 시간 정보.
  // 하루짜리이고 시간을 알면 그 시각부터 2시간, 아니면 종일 일정(여러 날이면 마지막 날까지).
  function eventTimes(s) {
    const t = parseKoTime(s.time);
    const multi = s.end && s.end !== s.start;
    if (t && !multi) {
      const start = new Date(`${s.start}T${pad(t.h)}:${pad(t.m)}:00+09:00`);
      const end = new Date(start.getTime() + 2 * 3600000);
      return { allDay: false, start, end };
    }
    return { allDay: true, startDate: ymd(addDays(s.start, 0)), endDate: ymd(addDays(s.end || s.start, 1)) };
  }

  function describe(s, pageUrl) {
    return [s.time && (s.end && s.end !== s.start) ? `시간: ${s.time}` : '', s.note, s.place ? `장소: ${s.place}` : '', `서진나루 ${pageUrl}`]
      .filter(Boolean).join('\n');
  }

  function icsEscape(v) {
    return String(v || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  }

  function toIcs(s, pageUrl, now) {
    const t = eventTimes(s);
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//jinnaru.com//서진나루//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${icsEscape(s.id || s.start)}@jinnaru.com`,
      `DTSTAMP:${utcStamp(now || new Date())}`,
      ...(t.allDay
        ? [`DTSTART;VALUE=DATE:${t.startDate}`, `DTEND;VALUE=DATE:${t.endDate}`]
        : [`DTSTART:${utcStamp(t.start)}`, `DTEND:${utcStamp(t.end)}`]),
      `SUMMARY:${icsEscape('박서진 · ' + s.title)}`,
      s.place ? `LOCATION:${icsEscape(s.place)}` : null,
      `DESCRIPTION:${icsEscape(describe(s, pageUrl))}`,
      `URL:${pageUrl}`,
      ...(t.allDay ? [] : ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(s.title)}`, 'TRIGGER:-PT1H', 'END:VALARM']),
      'END:VEVENT', 'END:VCALENDAR',
    ].filter(Boolean);
    return lines.join('\r\n') + '\r\n';
  }

  function googleUrl(s, pageUrl) {
    const t = eventTimes(s);
    const dates = t.allDay ? `${t.startDate}/${t.endDate}` : `${utcStamp(t.start)}/${utcStamp(t.end)}`;
    const q = new URLSearchParams({
      action: 'TEMPLATE', text: '박서진 · ' + s.title, dates,
      details: describe(s, pageUrl), location: s.place || '', ctz: 'Asia/Seoul',
    });
    return 'https://calendar.google.com/calendar/render?' + q.toString();
  }

  // 안드로이드: 휴대폰에 깔린 기본 달력 앱(삼성 캘린더, 구글 캘린더 등)의 '일정 추가' 화면을 바로 연다.
  // 달력 앱이 이 방식을 못 받으면 구글 캘린더 웹으로 넘어간다.
  function androidIntentUrl(s, pageUrl) {
    const t = eventTimes(s);
    const ms = (ymdStr) => Date.UTC(+ymdStr.slice(0, 4), +ymdStr.slice(4, 6) - 1, +ymdStr.slice(6, 8));
    const enc = encodeURIComponent;
    const parts = [
      'action=android.intent.action.INSERT',
      'type=vnd.android.cursor.dir/event',
      `S.title=${enc('박서진 · ' + s.title)}`,
      `S.description=${enc(describe(s, pageUrl))}`,
      s.place ? `S.eventLocation=${enc(s.place)}` : null,
      ...(t.allDay
        ? [`l.beginTime=${ms(t.startDate)}`, `l.endTime=${ms(t.endDate)}`, 'B.allDay=true']
        : [`l.beginTime=${t.start.getTime()}`, `l.endTime=${t.end.getTime()}`]),
      `S.browser_fallback_url=${enc(googleUrl(s, pageUrl))}`,
    ].filter(Boolean);
    return `intent://#Intent;${parts.join(';')};end`;
  }

  root.SJCal = { parseKoTime, eventTimes, toIcs, googleUrl, androidIntentUrl };
})(globalThis);
