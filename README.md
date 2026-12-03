# 서진나루

박서진 활동 일정, 콘서트 예매 정보, 최신 기사, 새 영상을 한 페이지에 모은 **비공식 팬 사이트**입니다.

- 화면: `index.html`, `assets/`
- 자료: `data/` (사이트가 읽는 파일)
- 설정: `config/` (유튜브 채널, 기사 검색어, 기사 판단)
- 수집 프로그램: `scripts/`
- 매일 작업 절차: [ROUTINE.md](ROUTINE.md)

외부 패키지가 필요 없습니다. Node.js 20 이상만 있으면 됩니다.

## 내 PC에서 보기

```
node scripts/serve.mjs
```

브라우저에서 http://localhost:8080 을 엽니다.

## 기사·영상 새로 받기

```
node scripts/update.mjs
```

매일 자동으로 돌릴 때는 Claude 클라우드 예약 작업이 [ROUTINE.md](ROUTINE.md) 순서대로 실행합니다.

## 자주 하는 일

| 하고 싶은 일 | 고칠 파일 |
|---|---|
| 일정 추가·변경·취소 | `data/schedule.json` |
| 콘서트 예매 정보 | `data/concerts.json` |
| 일정 후보 확인 | `data/schedule-candidates.json` (확인 후 `schedule.json`으로 옮김) |
| 유튜브 채널 추가·삭제 | `config/channels.json` |
| 잘못 묶이거나 엉뚱한 기사 고치기 | `config/news-overrides.json` 후 `node scripts/update.mjs --rebuild` |

Claude에게 "일정 후보 보여줘", "12월 20일 일정 추가해줘", "이 기사 숨겨줘"처럼 말해도 됩니다.

### 일정 한 건의 모양

```json
{
  "id": "2026-12-05-ulsan",
  "start": "2026-12-05",
  "end": "",
  "time": "오후 7:30",
  "type": "행사",
  "title": "JCN 우리동네 가수왕 왕중왕전",
  "place": "울산 KBS 울산홀",
  "note": "오후 6시부터 선착순 입장",
  "status": "확정",
  "sources": [{ "label": "출처 이름", "url": "https://..." }],
  "checked": "2026-12-01"
}
```

- `type`: 행사 · 방송 · 콘서트
- `status`: 확정 · 확인 중 · 변경 · 취소
- 지난 일정은 화면에서 자동으로 사라집니다. 지우지 않아도 됩니다.

## 운영 원칙

- 기사는 **제목과 원문 링크만** 싣습니다. 본문을 옮기지 않습니다.
- 영상은 **유튜브 링크와 썸네일**로만 소개합니다. 내려받거나 다시 올리지 않습니다.
- 일정은 **출처를 확인한 것만** 올립니다. 비공개 행사와 회원 참석 안내는 싣지 않습니다.
- 박서진 님의 얼굴을 AI로 만들어 쓰지 않습니다.

## 지금은 조용히 운영 중

검색엔진에 나오지 않게 막아 두었습니다. 팬들에게 알릴 때는 아래 두 곳을 고칩니다.

1. `robots.txt`의 `Disallow: /` 줄을 지운다.
2. `index.html`의 `<meta name="robots" content="noindex, nofollow">` 줄을 지운다.
