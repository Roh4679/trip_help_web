// 공유 표 저장소 (PLANNING_v2.md 5.3). 표 하나 = { id, version, name, plan }
// - Vercel: Upstash Redis (Marketplace에서 추가하면 환경 변수가 생긴다). 라이브러리 없이 REST로
// - 내 컴퓨터: 환경 변수가 없으면 .data/sheets.json 파일 (설정 없이 실행)
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const REDIS_URL = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN
const KEY = (id) => `sheet:${id}`

async function redis(...command) {
  const res = await fetch(REDIS_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  })
  if (!res.ok) throw new Error(`Redis ${res.status}`)
  return (await res.json()).result
}

function redisStore() {
  return {
    kind: 'redis',
    async get(id) {
      const raw = await redis('GET', KEY(id))
      return raw ? JSON.parse(raw) : null
    },
    async put(sheet) {
      await redis('SET', KEY(sheet.id), JSON.stringify(sheet))
    },
    async del(id) {
      await redis('DEL', KEY(id))
    },
  }
}

// 파일 하나에 { id: 표 } 로 모아 둔다. 시연·제출용 (동시에 많이 쓰는 용도가 아님)
function fileStore(path) {
  const read = async () => {
    try {
      return JSON.parse(await readFile(path, 'utf8'))
    } catch {
      return {}
    }
  }
  return {
    kind: 'file',
    async get(id) {
      return (await read())[id] ?? null
    },
    async put(sheet) {
      const all = await read()
      all[sheet.id] = sheet
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, JSON.stringify(all))
    },
    async del(id) {
      const all = await read()
      delete all[id]
      await writeFile(path, JSON.stringify(all))
    },
  }
}

// Vercel에는 파일을 계속 둘 곳이 없다: Redis가 없으면 저장소 없음(null) → API가 503으로 알린다
export function makeStore(path = resolve(import.meta.dirname, '../.data/sheets.json')) {
  if (REDIS_URL && REDIS_TOKEN) return redisStore()
  return process.env.VERCEL ? null : fileStore(path)
}
