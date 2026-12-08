import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlLines, parseTj, parseKy, songKey, mergeSongs } from '../scripts/karaoke.mjs';

test('태진 검색 결과 읽기 (MV·최신 기종 표시 줄 포함)', () => {
  const lines = htmlLines(`<li>곡번호</li><li>43451</li><li>꿀팁&#8203;</li><li>박서진</li>
    <li>곡번호</li><li>48575</li><li>MV</li><li>밀어 밀어</li>
    <li>곡번호</li><li>42751</li><li>60이상 반주기 전용곡</li><li>때문에</li>
    <li>곡번호</li><li>43471</li><li>인생 면허증</li><li>박구윤</li>`);
  assert.deepEqual(parseTj(lines), [
    { no: '43451', title: '꿀팁', singer: '박서진', note: '' },
    { no: '48575', title: '밀어 밀어', singer: '박서진', note: '' },
    { no: '42751', title: '때문에', singer: '박서진', note: '태진은 일부 최신 기종에서만' },
    { no: '43471', title: '인생 면허증', singer: '박구윤', note: '' },
  ]);
});

test('금영 검색 결과 읽기', () => {
  const lines = htmlLines('<td>71569</td><td>꿀팁</td><td>박서진</td><button>닫기</button><p>가사</p>');
  assert.deepEqual(parseKy(lines), [{ no: '71569', title: '꿀팁', singer: '박서진', note: '' }]);
});

test('같은 곡 맞추기', () => {
  assert.equal(songKey('대박디스코(어쩌다사장3 OST)'), songKey('대박 디스코'));
  assert.equal(songKey('세월이길 장사있나 (2026)'), songKey('세월 이길 장사 있나'));
  assert.notEqual(songKey('첫눈에 반해버린 사람아(Dance ver.)'), songKey('첫눈에 반해 버린 사람아'));
});

test('두 회사 목록 합치기', () => {
  const tj = [
    { no: '43451', title: '꿀팁', singer: '박서진', note: '' },
    { no: '43471', title: '인생 면허증', singer: '박구윤', note: '' },
    { no: '44567', title: '추억으로 가는 당신', singer: '김경민,', note: '' },
    { no: '85910', title: '대박디스코(어쩌다사장3 OST)', singer: '박서진', note: '' },
  ];
  const ky = [{ no: '80929', title: '대박 디스코', singer: '박서진', note: '' }, { no: '71569', title: '꿀팁', singer: '박서진', note: '' }];
  const songs = mergeSongs(tj, ky, { notes: { '대박 디스코': 'OST' }, alsoInclude: ['추억으로 가는 당신'] });
  assert.deepEqual(songs, [
    { title: '꿀팁', tj: '43451', ky: '71569', note: '' },
    { title: '대박 디스코', tj: '85910', ky: '80929', note: 'OST' },
    { title: '추억으로 가는 당신', tj: '44567', ky: '', note: '' },
  ]);
});
