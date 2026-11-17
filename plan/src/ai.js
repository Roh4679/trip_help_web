// AI로 일정 짜기 (PLANNING_AI.md): 질문 만들기, ChatGPT 주소, 도시 확인
import countries from '../../map/src/data/countries.json' with { type: 'json' }
import { citiesOf } from '../../map/src/utils/search.js'
import { AI_PROMPT, AI_TIME_RANGES, AI_ANY_KEYWORD, AI_URL_MAX, CHATGPT_URL } from './config.js'
import { dayLabel } from './time.js'

// 고를 수 있는 나라: 상세 데이터가 있는 나라 (여행 금지 나라는 뺀다). key는 지도 id, 작은 곳은 iso2
export const AI_COUNTRIES = countries
  .filter((c) => !c.risk?.blocked)
  .map((c) => {
    const key = c.id ?? c.iso2
    return { key, name: c.name, cities: citiesOf({ id: key, name: c.name, data: c }) }
  })

const norm = (s) => s.replace(/\s+/g, '').toLowerCase()

// 나라에 맞는 도시인지: ok(그 나라 도시나 나라 이름) / other(다른 나라 도시 → country) / unknown(어느 목록에도 없음)
export function checkCity(countryKey, city, list = AI_COUNTRIES) {
  const c = norm(city)
  const has = (k) => [k.name, ...k.cities].some((n) => norm(n) === c)
  const mine = list.find((k) => k.key === countryKey)
  if (mine && has(mine)) return { status: 'ok' }
  const other = list.find((k) => k.key !== countryKey && has(k))
  return other ? { status: 'other', country: other } : { status: 'unknown' }
}

// 질문 글. choice = { country, city, wants: [..], time: 'day'|'night'|'any' }, plan = 지금 표 { startDate, days }
export function buildPrompt(choice, plan) {
  const range = AI_TIME_RANGES.find((r) => r.id === choice.time) ?? AI_TIME_RANGES.at(-1)
  const date = (i) => dayLabel(plan.startDate, i).date.replace(' (', '(')
  const values = {
    city: choice.city.trim(),
    country: choice.country,
    days: plan.days,
    first: date(0),
    last: date(plan.days - 1),
    wants: choice.wants.length ? choice.wants.join(', ') : AI_ANY_KEYWORD,
    from: range.from,
    to: range.to,
  }
  return AI_PROMPT.replace(/\{(\w+)\}/g, (m, k) => (k in values ? values[k] : m))
}

// 질문이 미리 들어간 ChatGPT 주소. 너무 길면 null (질문 없이 열고 Ctrl+V 안내)
export function buildChatGptUrl(prompt, max = AI_URL_MAX) {
  const url = `${CHATGPT_URL}?q=${encodeURIComponent(prompt)}`
  return url.length <= max ? url : null
}
