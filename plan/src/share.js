// 공유 표 서버와 주고받기 (PLANNING_v2.md 5장). 서버: server/app.js
const API = '/api/sheets'

async function json(res) {
  if (!res.ok && res.status !== 409) throw new Error(`공유 서버 ${res.status}`)
  return res.json()
}
const send = (method, url, body) => fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

// 새로 공유 → { id, version, name, plan }
export const createShare = async (name, plan) => json(await send('POST', API, { name, plan }))

// 가져오기 → 표 또는 null(없는 번호)
export async function fetchShare(id) {
  const res = await fetch(`${API}/${encodeURIComponent(id)}`)
  return res.status === 404 ? null : json(res)
}

// 저장 → { sheet } 또는 { conflict: true, sheet: 서버 표 } (다른 사람이 먼저 고침)
export async function saveShare(id, version, name, plan) {
  const res = await send('PUT', `${API}/${encodeURIComponent(id)}`, { version, name, plan })
  const body = await json(res)
  return res.status === 409 ? { conflict: true, sheet: body.sheet } : { sheet: body }
}

// 링크 ↔ 공유 번호
export const shareLink = (id) => `${window.location.origin}${window.location.pathname}#/plan/s/${id}`
export const shareIdFromHash = (hash) => /^#\/plan\/s\/([\w-]+)/.exec(hash)?.[1] ?? null
