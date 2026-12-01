// 공유 일정표 API (PLANNING_v2.md 5.3). Express 앱 하나를 Vercel 함수(api/)와 내 컴퓨터(server/index.js)가 같이 쓴다
//   POST /api/sheets      { name, plan }          → 201 { id, version: 1, name, plan }
//   GET  /api/sheets/:id                           → 200 표 / 404
//   PUT  /api/sheets/:id  { version, name, plan } → 200 새 표(version + 1) / 409 { sheet: 서버 표 } (다른 사람이 먼저 고침)
//   DELETE /api/sheets/:id  (머리글 X-Owner-Key)   → 204 지움 / 403 원래 공유한 사람이 아님
// 원래 공유한 사람: 만들 때(POST) 한 번만 주는 ownerKey를 가진 사람. 서버에는 그 해시만 둔다
import express from 'express'
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto'
import { checkPlan } from '../plan/src/persist.js'
import { clampText } from '../plan/src/packing.js'
import { makeStore } from './store.js'

// 받은 표 검사: 모양이 이상하면 null (일정표가 저장할 때 쓰는 검사 함수를 그대로 쓴다)
function clean(body) {
  const plan = checkPlan(body?.plan)
  const name = typeof body?.name === 'string' ? clampText(body.name.trim()) : ''
  return plan && name ? { name, plan } : null
}

const hash = (key) => createHash('sha256').update(String(key)).digest()
// 저장한 표에서 원래 공유한 사람 표시(ownerHash)는 빼고 돌려준다
const pub = ({ ownerHash: _o, ...sheet }) => sheet

export function makeApp(store = makeStore()) {
  const app = express()
  app.use(express.json({ limit: '100kb' })) // 한 표 최대 크기
  // 배포 서버에 저장소(Upstash Redis)가 아직 연결되지 않음
  app.use('/api', (req, res, next) => (store ? next() : res.status(503).json({ error: '공유 저장소가 연결되지 않았어요' })))

  app.post('/api/sheets', async (req, res) => {
    const data = clean(req.body)
    if (!data) return res.status(400).json({ error: '표 모양이 이상해요' })
    const ownerKey = randomBytes(18).toString('base64url')
    const sheet = { id: randomBytes(8).toString('base64url'), version: 1, ...data, ownerHash: hash(ownerKey).toString('hex') }
    await store.put(sheet)
    res.status(201).json({ ...pub(sheet), ownerKey }) // ownerKey는 이때 한 번만
  })

  app.get('/api/sheets/:id', async (req, res) => {
    const sheet = await store.get(req.params.id)
    if (!sheet) return res.status(404).json({ error: '공유된 표가 없어요' })
    res.json(pub(sheet))
  })

  // 나중 저장이 이김 + 안내: 내가 가진 버전이 서버 버전과 다르면 거절하고 서버 표를 돌려준다
  // ponytail: 읽고-쓰기 사이가 원자적이지 않다 (아주 짧은 순간 두 저장이 겹치면 한쪽이 덮임). 사람이 손으로 고치는 속도에선 충분, 필요하면 Redis WATCH/Lua로
  app.put('/api/sheets/:id', async (req, res) => {
    const data = clean(req.body)
    if (!data || !Number.isInteger(req.body.version)) return res.status(400).json({ error: '표 모양이 이상해요' })
    const now = await store.get(req.params.id)
    if (!now) return res.status(404).json({ error: '공유된 표가 없어요' })
    if (now.version !== req.body.version) return res.status(409).json({ sheet: pub(now) })
    const sheet = { id: now.id, version: now.version + 1, ...data, ownerHash: now.ownerHash }
    await store.put(sheet)
    res.json(pub(sheet))
  })

  // 원래 공유한 사람이 지우면 모두에게서 없어진다 (같이 쓰던 사람은 다음 가져오기에서 404를 받고 탭을 지운다)
  app.delete('/api/sheets/:id', async (req, res) => {
    const now = await store.get(req.params.id)
    if (!now) return res.status(404).json({ error: '공유된 표가 없어요' })
    const given = hash(req.get('X-Owner-Key') ?? '')
    const owner = now.ownerHash ? Buffer.from(now.ownerHash, 'hex') : null
    if (!owner || !timingSafeEqual(given, owner)) return res.status(403).json({ error: '표를 처음 공유한 사람만 모두에게서 지울 수 있어요' })
    await store.del(now.id)
    res.status(204).end()
  })

  // 예상 못 한 오류(저장소 연결 실패 등)는 500, 요청이 깨졌으면 4xx
  app.use('/api', (err, req, res, _next) => {
    const status = err.status >= 400 && err.status < 500 ? err.status : 500 // 깨진 JSON 400, 너무 큼 413
    if (status === 500) console.error(err)
    res.status(status).json({ error: status === 500 ? '서버 오류' : '요청이 이상해요' })
  })
  return app
}

export default makeApp()
