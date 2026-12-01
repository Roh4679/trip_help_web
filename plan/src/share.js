// 공유 표 서버와 주고받기 (PLANNING_v2.md 5장). 서버: server/app.js
const API = '/api/sheets'

async function json(res) {
  if (!res.ok && res.status !== 409) throw Object.assign(new Error(`공유 서버 ${res.status}`), { status: res.status })
  return res.json()
}
const send = (method, url, body) => fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

// 새로 공유 → { id, version, name, plan, ownerKey } — ownerKey는 처음 공유한 사람만 가진다 (모두에게서 지울 때 씀)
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

// 처음 공유한 사람이 지우기 → 모두에게서 없어진다. 이미 없으면(404) 지운 것으로 본다
export async function deleteShare(id, ownerKey) {
  const res = await fetch(`${API}/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { 'X-Owner-Key': ownerKey } })
  if (!res.ok && res.status !== 404) throw Object.assign(new Error(`공유 서버 ${res.status}`), { status: res.status })
}

// 실패 안내 문구: 503 = 배포 서버에 저장소가 아직 연결되지 않음, 응답이 없으면 인터넷·서버 문제
export const shareErrorText = (err, what) =>
  err?.status === 503
    ? `${what}: 공유 저장소가 아직 연결되지 않았어요 (Vercel에 Upstash Redis 연결 필요)`
    : err?.status
      ? `${what}: 서버 오류(${err.status})예요. 잠시 뒤 다시 해 주세요`
      : `${what}: 서버에 연결하지 못했어요. 인터넷 연결이나 서버가 켜져 있는지 확인해 주세요`

// 링크 ↔ 공유 번호
export const shareLink = (id) => `${window.location.origin}${window.location.pathname}#/plan/s/${id}`
export const shareIdFromHash = (hash) => /^#\/plan\/s\/([\w-]+)/.exec(hash)?.[1] ?? null
