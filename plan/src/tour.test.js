// 실행: node plan/src/tour.test.js — 사용법 안내: 단계 목록, 말풍선 자리
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { TOUR_STEPS, BUBBLE_W, bubblePlace } from './tour.js'

// 단계마다 비출 곳이 화면 코드에 data-tour로 표시돼 있다 (이름이 틀리면 말풍선만 가운데에 뜨므로 시험으로 막는다)
const src = readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.jsx')).map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n')
for (const s of TOUR_STEPS) assert.ok(src.includes(`data-tour="${s.target}"`), `data-tour="${s.target}" 없음`)
assert.equal(new Set(TOUR_STEPS.map((s) => s.target)).size, TOUR_STEPS.length) // 같은 곳을 두 번 비추지 않음

const view = { w: 1280, h: 800 }
// 아래에 공간이 있으면 아래 (여백 6 + 간격 10)
assert.deepEqual(bubblePlace({ left: 100, top: 100, bottom: 140 }, view, 160), { left: 100, top: 156 })
// 아래가 모자라면 위로
assert.deepEqual(bubblePlace({ left: 100, top: 600, bottom: 700 }, view, 160), { left: 100, top: 600 - 6 - 10 - 160 })
// 오른쪽 끝에 붙은 곳: 말풍선이 화면 밖으로 안 나가게
assert.equal(bubblePlace({ left: 1250, top: 100, bottom: 130 }, view, 160).left, 1280 - BUBBLE_W - 8)
// 비출 곳이 없으면 가운데
assert.deepEqual(bubblePlace(null, view, 160), { left: (1280 - BUBBLE_W) / 2, top: (800 - 160) / 2 })
console.log('ok')
