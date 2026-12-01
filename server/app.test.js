// 실행: node server/app.test.js — 공유 일정표 API (파일 저장소를 임시 폴더에 두고 실제로 요청을 보낸다)
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeApp } from './app.js'
import { makeStore } from './store.js'
import { emptyPlan } from '../plan/src/persist.js'

const dir = mkdtempSync(join(tmpdir(), 'sheets-'))
const server = makeApp(makeStore(join(dir, 'sheets.json'))).listen(0)
const base = `http://localhost:${server.address().port}/api/sheets`
const call = async (method, url, body) => {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  return { status: res.status, body: await res.json() }
}

try {
  const plan = { ...emptyPlan('2026-12-01'), country: '392' }

  // 만들기 → 가져오기
  const made = await call('POST', base, { name: '  오사카 여행  ', plan })
  assert.equal(made.status, 201)
  assert.equal(made.body.version, 1)
  assert.equal(made.body.name, '오사카 여행') // 앞뒤 공백 정리
  assert.ok(/^[\w-]{11}$/.test(made.body.id))
  const got = await call('GET', `${base}/${made.body.id}`)
  const { ownerKey: _k, ...madePublic } = made.body
  assert.deepEqual(got.body, madePublic)

  // 고치기: 버전이 맞으면 저장하고 버전 + 1
  const memo = { ...plan, memo: '숙소 예약 번호 1234' }
  const saved = await call('PUT', `${base}/${made.body.id}`, { version: 1, name: '오사카', plan: memo })
  assert.deepEqual([saved.status, saved.body.version, saved.body.plan.memo], [200, 2, '숙소 예약 번호 1234'])

  // 다른 사람이 먼저 고쳤으면(옛 버전으로 저장) 409 + 서버 표
  const late = await call('PUT', `${base}/${made.body.id}`, { version: 1, name: '오사카', plan })
  assert.equal(late.status, 409)
  assert.equal(late.body.sheet.ownerHash, undefined)
  assert.deepEqual([late.body.sheet.version, late.body.sheet.plan.memo], [2, '숙소 예약 번호 1234'])

  // 원래 공유한 사람만 지울 수 있다. 만들 때만 ownerKey를 주고, 다른 응답에는 주인 표시가 없다
  assert.ok(made.body.ownerKey)
  assert.equal(got.body.ownerKey, undefined)
  assert.equal(got.body.ownerHash, undefined)
  const del = (key) => fetch(`${base}/${made.body.id}`, { method: 'DELETE', headers: key ? { 'X-Owner-Key': key } : {} })
  assert.equal((await del()).status, 403) // 열쇠 없음
  assert.equal((await del('wrong-key')).status, 403)
  assert.equal((await del(made.body.ownerKey)).status, 204)
  assert.equal((await call('GET', `${base}/${made.body.id}`)).status, 404) // 모두에게서 없어짐
  assert.equal((await del(made.body.ownerKey)).status, 404)

  // 이상한 요청
  assert.equal((await call('GET', `${base}/없는번호`)).status, 404)
  assert.equal((await call('PUT', `${base}/없는번호`, { version: 1, name: 'a', plan })).status, 404)
  assert.equal((await call('POST', base, { name: '이름', plan: { 망가짐: 1 } })).status, 400) // 표 모양 검사
  assert.equal((await call('POST', base, { name: '   ', plan })).status, 400) // 빈 이름
  assert.equal((await call('PUT', `${base}/${made.body.id}`, { name: 'a', plan })).status, 400) // 버전 없음
  const big = await call('POST', base, { name: '큼', plan: { ...plan, memo: 'x'.repeat(200_000) } })
  assert.equal(big.status, 413) // 100KB 넘음
  // 저장소가 없으면(Vercel에 Redis 미연결) 503
  const bare = makeApp(null).listen(0)
  const r503 = await fetch(`http://localhost:${bare.address().port}/api/sheets/x`)
  bare.close()
  assert.equal(r503.status, 503)
  console.log('ok')
} finally {
  server.close()
  rmSync(dir, { recursive: true, force: true })
}
