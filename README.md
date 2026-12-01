# 여행지 선택 도우미 웹

세계지도에서 나라별 여행경보·기후·입국 정보를 보고, 조건에 맞는 여행지를 추천받고, 일정표를 짜서 다른 사람과 링크로 같이 고칠 수 있는 웹.

- 배포: https://trip-help-web.vercel.app
- 화면: React 19 + Vite, 지도 d3-geo, UI Astryx
- 서버: **Node.js (Express)** — 링크로 공유한 일정표 저장 (`server/`)

## 실행 (Node.js 20.11 이상)

```bash
npm install
npm start        # 화면을 빌드하고 서버 실행 → http://localhost:3000
```

- `npm run dev` — 개발용. 코드를 고치면 화면에 바로 반영 (같은 주소 http://localhost:3000)
- `npm test` — 자동 시험 (지도 계산, 추천, 일정표, AI 일정, 공유 서버 API)
- `npm run check-risk` — 외교부 해외안전여행(0404)과 데이터의 여행경보 비교

내 컴퓨터에서 실행하면 공유한 일정표는 `.data/sheets.json` 파일에 저장된다(데이터베이스 설정 필요 없음).

## 폴더

| 폴더 | 내용 | 기획서 |
|---|---|---|
| `map/` | 세계지도, 나라 상세, 여행지 추천, 나라·도시 검색 | `PLANNING_map.md`, 데이터 확인 `map/VERIFY.md` |
| `plan/` | 일정표 짜기 (블록 끌기, 여러 표, 준비물, PNG), AI로 일정 짜기, 공유 | `PLANNING_plan.md`, `PLANNING_AI.md`, `PLANNING_v2.md` |
| `server/` | Node.js(Express) 공유 일정표 API와 실행 서버 | `PLANNING_v2.md` 5장 |
| `api/` | Vercel 배포용 함수 (`server/app.js`를 그대로 씀) | |
| `shared/` | 지도와 일정표가 같이 쓰는 색·글꼴 | |

## 공유 일정표 API

| 요청 | 하는 일 |
|---|---|
| `POST /api/sheets` `{ name, plan }` | 표를 공유하고 공유 번호와 지우기용 열쇠(`ownerKey`, 이때 한 번만)를 받는다 |
| `GET /api/sheets/:id` | 공유된 표를 가져온다 |
| `PUT /api/sheets/:id` `{ version, name, plan }` | 고친 표를 저장한다. 그 사이 다른 사람이 먼저 고쳤으면 `409`와 최신 표 |
| `DELETE /api/sheets/:id` (머리글 `X-Owner-Key`) | 처음 공유한 사람이 표를 지운다 (모두에게서 없어짐). 열쇠가 틀리면 `403` |

## 배포 (Vercel)

`main`에 push하면 자동 배포. 공유 표 저장에는 Upstash Redis가 필요하다: Vercel 프로젝트 → **Storage** → Upstash(Redis) 추가 → 이 프로젝트에 연결하면 환경 변수(`KV_REST_API_URL`, `KV_REST_API_TOKEN`)가 생긴다. 그 뒤 다시 배포.
