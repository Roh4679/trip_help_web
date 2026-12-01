// 내 컴퓨터에서 실행하는 Node.js 서버: 일정표 공유 API + 화면을 한 주소로 (http://localhost:3000)
//   npm start   → 빌드한 화면(dist) + API
//   npm run dev → Vite 개발 화면(고치면 바로 반영) + API
import express from 'express'
import { resolve } from 'node:path'
import { makeApp } from './app.js'

const PORT = Number(process.env.PORT) || 3000
const isDev = process.argv.includes('--dev')
const root = resolve(import.meta.dirname, '..')
const app = makeApp()

if (isDev) {
  const { createServer } = await import('vite')
  const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'spa' })
  app.use(vite.middlewares)
} else {
  app.use(express.static(resolve(root, 'dist')))
}

app.listen(PORT, () => {
  const store = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL ? 'Upstash Redis' : '.data/sheets.json 파일'
  console.log(`일정표 서버: http://localhost:${PORT}  (${isDev ? '개발' : '빌드한 화면'}, 공유 표 저장: ${store})`)
})
