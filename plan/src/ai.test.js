// 실행: node plan/src/ai.test.js — 질문 만들기, ChatGPT 주소, 도시 확인, 답 읽기
import assert from 'node:assert/strict'
import { buildPrompt, buildChatGptUrl, checkCity, AI_COUNTRIES, parsePlan } from './ai.js'

const jp = AI_COUNTRIES.find((c) => c.name === '일본')
const fr = AI_COUNTRIES.find((c) => c.name === '프랑스')
assert.ok(jp.cities.includes('도쿄') && jp.cities.includes('오사카')) // climateCity + aliases 도시
assert.ok(!AI_COUNTRIES.some((c) => c.name === '북한' || c.name === '러시아')) // 여행 금지 나라는 없음
assert.ok(AI_COUNTRIES.some((c) => c.key === 'sg')) // 작은 곳은 iso2

// 도시 확인
assert.equal(checkCity(jp.key, '오사카').status, 'ok')
assert.equal(checkCity(jp.key, ' 오 사카 ').status, 'ok') // 띄어쓰기 무시
assert.equal(checkCity('sg', '싱가포르').status, 'ok') // 나라 이름 = 도시
const wrong = checkCity(fr.key, '오사카')
assert.equal(wrong.status, 'other')
assert.equal(wrong.country.name, '일본')
assert.equal(checkCity(jp.key, '요코하마').status, 'unknown') // 목록에 없음 (막지는 않음)

// 질문: 날짜는 표에서, 하고 싶은 것 없으면 골고루, 활동 시간
const plan = { startDate: '2026-11-13', days: 5 }
const q = buildPrompt({ country: '일본', city: '요코하마', wants: ['카페', '야경'], time: 'night' }, plan)
assert.ok(q.startsWith('요코하마(일본) 5일 여행 일정을 짜줘.\n날짜: 11월 13일(금) ~ 11월 17일(화)\n하고 싶은 것: 카페, 야경\n활동 시간: 11:00~24:00 사이'))
assert.ok(!/\{\w+\}/.test(q)) // 안 채운 자리 없음
const any = buildPrompt({ country: '일본', city: '도쿄', wants: [], time: undefined }, { startDate: '2026-12-30', days: 3 })
assert.ok(any.includes('하고 싶은 것: 골고루'))
assert.ok(any.includes('활동 시간: 08:00~24:00 사이')) // 기본 = 상관없음
assert.ok(any.includes('12월 30일(수) ~ 1월 1일(금)')) // 해가 넘어가도

// 주소: 보통 질문은 들어가고, 너무 길면 null
const url = buildChatGptUrl(q)
assert.ok(url.startsWith('https://chatgpt.com/?q='))
assert.equal(decodeURIComponent(url.split('?q=')[1]), q)
assert.equal(buildChatGptUrl(q, 100), null)

// ---- 답 읽기 (parsePlan) ----
const H = (h, m = 0) => h * 60 + m
const brief = (r) => r.days.map((d) => [d.day, d.items.map((it) => [it.start, it.end, it.type, it.title])])

// 정해진 형식 그대로 (코드 블록 안만)
const exact = `📋 아래 상자 오른쪽 위 [복사]를 눌러 사이트에 붙여넣어 주세요

\`\`\`
1일차
13:00-14:00 [식사] 차이나타운 - 점심
14:00-14:30 [이동] 차이나타운 → 미나토미라이 이동
2일차
09:00-10:30 [관광] 요코하마 항구 - 케이블카
\`\`\`
즐거운 여행 되세요!`
const r1 = parsePlan(exact)
assert.deepEqual(brief(r1), [
  [1, [[H(13), H(14), '식사', '차이나타운 - 점심'], [H(14), H(14, 30), '이동', '차이나타운 → 미나토미라이 이동']]],
  [2, [[H(9), H(10, 30), '관광', '요코하마 항구 - 케이블카']]],
])
assert.deepEqual(r1.skipped, [])

// 안내 문장까지 통째로 복사(코드 블록 표시 없음) → 안내 문장·설명은 버린다
const whole = `📋 아래 상자 오른쪽 위 [복사]를 눌러 사이트에 붙여넣어 주세요
1일차
13:00-14:00 [식사] 차이나타운 - 점심
이동은 3시간 정도 걸려요.`
assert.deepEqual(brief(parsePlan(whole)), [[1, [[H(13), H(14), '식사', '차이나타운 - 점심']]]])

// 날짜 줄 모양 여러 가지 + 글머리표·번호·굵게 + ~, 10시 표기 + 종류 (관광) / 쇼핑:
const loose = `### Day 1
- 10시 ~ 11시 30분 (관광) **오산바시** 터미널
2 일차
1. 9:00~10:00 쇼핑: 랜드마크 타워
**3일째**
• 10시 반 – 12시 [카페] 블루보틀`
assert.deepEqual(brief(parsePlan(loose)), [
  [1, [[H(10), H(11, 30), '관광', '오산바시 터미널']]],
  [2, [[H(9), H(10), '쇼핑', '랜드마크 타워']]],
  [3, [[H(10, 30), H(12), '카페', '블루보틀']]],
])

// 표 형식
const table = `| 시간 | 종류 | 장소 |
|---|---|---|
| 10:00-11:00 | [관광] | 산케이엔 |
| 12:00-13:00 | [식사] | 라멘 박물관 - 점심 |`
assert.deepEqual(brief(parsePlan(table)), [[1, [[H(10), H(11), '관광', '산케이엔'], [H(12), H(13), '식사', '라멘 박물관 - 점심']]]])

// 종류 없음 → 이름으로 추측, 시작만 있으면 다음 일정까지 / 마지막은 1시간
const guess = `1일차
10:00 시장 구경
11:00 점심
12:00 카페 거리
12:30 호텔 → 역 이동`
assert.deepEqual(brief(parsePlan(guess)), [[1, [
  [H(10), H(11), '관광', '시장 구경'],
  [H(11), H(12), '식사', '점심'],
  [H(12), H(12, 30), '카페', '카페 거리'],
  [H(12, 30), H(13, 30), '이동', '호텔 → 역 이동'],
]]])

// 30분 단위로 맞추기, 자정 넘김, 06:00 이전·26:00 이후는 못 읽은 줄
const edge = `1일차
10:10-10:50 [관광] 짧은 곳
23:00-01:00 [야경] 밤 산책
05:00-07:00 [관광] 너무 이른 곳
23:30-02:30 [야경] 너무 늦은 곳
14:00-15:00 [관광]`
const r5 = parsePlan(edge)
assert.deepEqual(brief(r5), [[1, [[H(10), H(11), '관광', '짧은 곳'], [H(23), H(25), '야경', '밤 산책']]]])
assert.deepEqual(r5.skipped.sort(), ['05:00-07:00 [관광] 너무 이른 곳', '23:30-02:30 [야경] 너무 늦은 곳', '14:00-15:00 [관광]'].sort())

// 날짜 줄이 없으면 시간이 되돌아가는 곳이 다음 날
const noDays = `09:00-10:00 [관광] A
20:00-21:00 [야경] B
09:00-10:00 [관광] C`
assert.deepEqual(brief(parsePlan(noDays)).map(([d, its]) => [d, its.map((it) => it[3])]), [[1, ['A', 'B']], [2, ['C']]])

// 요코하마 3일 예시 (ChatGPT 답처럼)
const yokohama = `📋 아래 상자 오른쪽 위 [복사]를 눌러 사이트에 붙여넣어 주세요

\`\`\`text
1일차
13:00-14:00 [식사] 차이나타운 - 점심
14:00-14:30 [이동] 차이나타운 → 미나토미라이 이동
14:30-16:00 [관광] 요코하마 항구 - 케이블카
16:00-17:00 [카페] 아카렌가 창고 - 카페
17:00-18:30 [쇼핑] 아카렌가 창고 - 쇼핑
18:30-20:00 [식사] 미나토미라이 - 저녁
20:00-21:00 [야경] 오산바시 - 야경
2일차
09:00-10:00 [식사] 호텔 근처 - 아침
10:00-10:30 [이동] 호텔 → 컵누들 뮤지엄 이동
10:30-12:30 [체험] 컵누들 뮤지엄 - 나만의 컵라면
12:30-13:30 [식사] 월드 포터스 - 점심
13:30-15:00 [관광] 야마시타 공원 - 산책
15:00-16:00 [휴식] 호텔 - 휴식
3일차
09:00-10:00 [식사] 호텔 - 아침
10:00-12:00 [쇼핑] 모토마치 - 쇼핑
12:00-13:00 [식사] 차이나타운 - 점심
13:00-15:00 [이동] 요코하마역 → 공항 이동
\`\`\``
const r6 = parsePlan(yokohama)
assert.deepEqual(r6.days.map((d) => d.items.length), [7, 6, 4])
assert.deepEqual(r6.skipped, [])
assert.deepEqual([...new Set(r6.days.flatMap((d) => d.items.map((it) => it.type)))].sort(), ['관광', '식사', '쇼핑', '야경', '이동', '체험', '카페', '휴식'].sort())

assert.deepEqual(parsePlan('죄송하지만 일정을 만들 수 없어요.'), { days: [], skipped: [] })
console.log('ok')
