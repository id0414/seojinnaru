import test from 'node:test';
import assert from 'node:assert/strict';

await import('../assets/votes.js');
const { nextDeadline, remaining, deadlineLabel } = globalThis.SJVote;
const kst = (s) => new Date(s + '+09:00');

test('매주 목요일 오후 3시 마감', () => {
  const v = { weekly: { weekday: 4, time: '15:00' } };
  // 월요일 → 그 주 목요일
  assert.equal(nextDeadline(v, kst('2026-12-07T10:00:00')).toISOString(), kst('2026-12-10T15:00:00').toISOString());
  // 목요일 오후 2시 → 같은 날 3시
  assert.equal(nextDeadline(v, kst('2026-12-10T14:00:00')).toISOString(), kst('2026-12-10T15:00:00').toISOString());
  // 목요일 오후 3시 넘으면 → 다음 주 목요일
  assert.equal(nextDeadline(v, kst('2026-12-10T15:00:01')).toISOString(), kst('2026-12-17T15:00:00').toISOString());
  // 한국 시간으로는 목요일 새벽이지만 UTC로는 수요일인 때
  assert.equal(nextDeadline(v, kst('2026-12-10T02:00:00')).toISOString(), kst('2026-12-10T15:00:00').toISOString());
  // until 이 지나면 끝
  assert.equal(nextDeadline({ ...v, until: '2026-12-15T00:00' }, kst('2026-12-11T00:00:00')), null);
});

test('정해진 마감', () => {
  assert.equal(nextDeadline({ end: '2026-12-23' }, kst('2026-12-08T10:00:00')).toISOString(), kst('2026-12-23T23:59:00').toISOString());
  assert.equal(nextDeadline({ end: '2026-12-23T18:00' }, kst('2026-12-08T10:00:00')).toISOString(), kst('2026-12-23T18:00:00').toISOString());
  assert.equal(nextDeadline({ end: '2026-12-01' }, kst('2026-12-08T10:00:00')), null);
  assert.equal(nextDeadline({}, kst('2026-12-08T10:00:00')), null);
});

test('남은 시간 글자', () => {
  const end = kst('2026-12-10T15:00:00');
  assert.deepEqual(remaining(end, kst('2026-12-07T12:00:00')), { text: '마감까지 3일 3시간', urgent: false });
  assert.deepEqual(remaining(end, kst('2026-12-09T20:00:00')), { text: '내일 마감 · 19시간 남음', urgent: true });
  assert.deepEqual(remaining(end, kst('2026-12-10T09:30:00')), { text: '오늘 마감 · 5시간 남음', urgent: true });
  assert.deepEqual(remaining(end, kst('2026-12-10T14:30:00')), { text: '곧 마감 · 30분 남음', urgent: true });
  assert.equal(deadlineLabel(end), '12월 10일(목) 오후 3:00');
});
