// 실행: node plan/src/ai.test.js — 질문 만들기, ChatGPT 주소, 도시 확인
import assert from 'node:assert/strict'
import { buildPrompt, buildChatGptUrl, checkCity, AI_COUNTRIES } from './ai.js'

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
console.log('ok')
