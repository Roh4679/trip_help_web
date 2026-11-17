// AI로 일정 짜기 (PLANNING_AI.md): 질문 만들기, ChatGPT 주소, 도시 확인
import countries from '../../map/src/data/countries.json' with { type: 'json' }
import { citiesOf } from '../../map/src/utils/search.js'
import { AI_PROMPT, AI_TIME_RANGES, AI_ANY_KEYWORD, AI_URL_MAX, CHATGPT_URL, AI_TYPE_COLOR, AI_READ_LIMIT, SLOT_MIN } from './config.js'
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

// ---- ChatGPT 답 읽기 (PLANNING_AI.md 7장) ----
const TYPES = Object.keys(AI_TYPE_COLOR)
const T = String.raw`(\d{1,2})(?::(\d{2})|\s*시(?!간)(?:\s*(\d{1,2})\s*분|\s*(반))?)` // 13:00, 9:00, 10시, 10시 30분, 10시 반
const ITEM = new RegExp(String.raw`^${T}(?:\s*[-~–—]\s*${T})?\s*(.*)$`)
const DAY = /^(?:day\s*(\d+)|(\d+)\s*일\s*(?:차|째))/i
const TYPE = /^(?:\[([^\]]+)\]|\(([^)]+)\)|([^\s:]+)\s*:)\s*(.*)$/ // [관광] / (관광) / 관광:

const toMin = (h, m, mm, half) => Number(h) * 60 + Number(m ?? mm ?? (half ? 30 : 0))

// 종류가 없을 때 이름으로 추측
function guessType(title) {
  if (/→|이동/.test(title)) return '이동'
  if (/식사|점심|저녁|아침|브런치/.test(title)) return '식사'
  if (/카페/.test(title)) return '카페'
  return '관광'
}

// 줄 꾸밈 걷어내기: 표 칸(|), 앞의 #·글머리표·번호, ** 같은 강조
function clean(line) {
  let s = line.trim()
  if (s.startsWith('|')) s = s.split('|').map((c) => c.trim()).filter(Boolean).join(' ')
  s = s.replace(/\*\*|__|`/g, '').replace(/^#+\s*/, '').replace(/^(?:[-*•·]|\d+[.)])\s+/, '')
  return s.trim()
}

// 코드 블록이 있으면 그 안의 줄만, 없으면 전체
function bodyLines(text) {
  const lines = text.replace(/\r/g, '').split('\n')
  if (!lines.some((l) => l.trim().startsWith('```'))) return lines
  const out = []
  let inside = false
  for (const l of lines) {
    if (l.trim().startsWith('```')) inside = !inside
    else if (inside) out.push(l)
  }
  return out
}

// 답 글 → { days: [{ day, items: [{ start, end, type, title }] }], skipped: [못 읽은 줄 원문] }. 시간은 그날 0시 기준 분
export function parsePlan(text) {
  const raw = [] // { day, start, end|null, type, title, line }
  const skipped = []
  const hasDayLines = bodyLines(text).some((l) => DAY.test(clean(l)))
  let day = 1
  for (const line of bodyLines(text)) {
    if (line.trim().startsWith('📋') || line.includes('[복사]') || line.includes('붙여넣어')) continue
    const s = clean(line)
    const d = DAY.exec(s)
    if (d) {
      day = Number(d[1] ?? d[2])
      continue
    }
    const m = ITEM.exec(s)
    if (!m) continue // 빈 줄, 설명 문장
    const start = toMin(m[1], m[2], m[3], m[4])
    let end = m[5] != null ? toMin(m[5], m[6], m[7], m[8]) : null
    let rest = m[9].replace(/^[|:\s]+/, '').trim()
    let type = null
    const t = TYPE.exec(rest)
    const word = t && (t[1] ?? t[2] ?? t[3]).trim()
    if (word && TYPES.includes(word)) {
      type = word
      rest = t[4].trim()
    }
    const title = rest.replace(/^[-–—:|\s]+/, '').trim()
    if (!title) {
      skipped.push(line.trim())
      continue
    }
    // 날짜 줄이 없으면 시간이 되돌아가는 곳을 다음 날로
    const prev = raw.at(-1)
    if (!hasDayLines && prev && start < prev.start) day = prev.day + 1
    if (end != null && end < start) end += 24 * 60 // 23:00-01:00 → 자정 넘김
    raw.push({ day, start, end, type: type ?? guessType(title), title, line: line.trim() })
  }

  const days = new Map()
  raw.forEach((it, i) => {
    // 시작만 있으면 같은 날 다음 일정 시작까지, 마지막은 1시간
    const next = raw[i + 1]
    let end = it.end ?? (next && next.day === it.day && next.start > it.start ? next.start : it.start + 60)
    const start = Math.floor(it.start / SLOT_MIN) * SLOT_MIN
    end = Math.max(Math.ceil(end / SLOT_MIN) * SLOT_MIN, start + SLOT_MIN)
    if (start < AI_READ_LIMIT.from || end > AI_READ_LIMIT.to) return skipped.push(it.line)
    if (!days.has(it.day)) days.set(it.day, [])
    days.get(it.day).push({ start, end, type: it.type, title: it.title })
  })
  return { days: [...days].sort((a, b) => a[0] - b[0]).map(([day, items]) => ({ day, items })), skipped }
}
