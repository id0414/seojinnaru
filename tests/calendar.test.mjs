import test from 'node:test';
import assert from 'node:assert/strict';

// 브라우저용 스크립트라 불러오면 globalThis.SJCal 에 붙는다.
await import('../assets/calendar.js');
const { parseKoTime, eventTimes, toIcs, googleUrl } = globalThis.SJCal;

test('한국어 시간 읽기', () => {
  assert.deepEqual(parseKoTime('오후 7:30'), { h: 19, m: 30 });
  assert.deepEqual(parseKoTime('오후 5시'), { h: 17, m: 0 });
  assert.deepEqual(parseKoTime('밤 10:35'), { h: 22, m: 35 });
  assert.deepEqual(parseKoTime('오전 11시 30분'), { h: 11, m: 30 });
  assert.deepEqual(parseKoTime('낮 12시'), { h: 12, m: 0 });
  assert.deepEqual(parseKoTime('오전 12:10'), { h: 0, m: 10 });
  assert.equal(parseKoTime(''), null);
  assert.equal(parseKoTime('미정'), null);
});

test('시간을 아는 하루 일정은 한국 시간 기준 2시간짜리', () => {
  const t = eventTimes({ start: '2026-12-10', time: '오후 7:00' });
  assert.equal(t.allDay, false);
  assert.equal(t.start.toISOString(), '2026-12-10T10:00:00.000Z');
  assert.equal(t.end.toISOString(), '2026-12-10T12:00:00.000Z');
});

test('시간이 없거나 여러 날이면 종일 일정', () => {
  assert.deepEqual(eventTimes({ start: '2026-12-10', time: '' }), { allDay: true, startDate: '20261210', endDate: '20261211' });
  assert.deepEqual(eventTimes({ start: '2026-12-25', end: '2026-12-26', time: '오후 5:00' }),
    { allDay: true, startDate: '20261225', endDate: '20261227' });
});

test('ics 파일 모양', () => {
  const ics = toIcs({ id: 'x1', start: '2026-12-10', time: '오후 7:00', title: '송년음악회, 괴산', place: '괴산문화예술회관' },
    'https://jinnaru.com/', new Date('2026-12-08T00:00:00Z'));
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /\r\nDTSTART:20261210T100000Z\r\n/);
  assert.match(ics, /\r\nSUMMARY:박서진 · 송년음악회\\, 괴산\r\n/);
  assert.match(ics, /\r\nTRIGGER:-PT1H\r\n/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
});

test('구글 캘린더 링크', () => {
  const u = new URL(googleUrl({ start: '2026-12-10', time: '', title: '방송', place: '' }, 'https://jinnaru.com/'));
  assert.equal(u.hostname, 'calendar.google.com');
  assert.equal(u.searchParams.get('dates'), '20261210/20261211');
  assert.equal(u.searchParams.get('text'), '박서진 · 방송');
});
