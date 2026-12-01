import { useEffect, useLayoutEffect, useRef } from 'react'
import { saveShare, fetchShare, shareErrorText } from './share.js'

// 공유 중인 표 맞추기 (PLANNING_v2.md 5.2). 보고 있는 표가 공유 중(sheet.shareId)일 때만
// - 고치면 0.8초 모아서 서버에 저장. 다른 사람이 먼저 고쳤으면(409) 서버 내용으로 바꾸고 알린다
// - 5초마다, 그리고 창에 돌아올 때 서버에서 새 내용을 가져온다 (내가 아직 저장 안 한 수정이 있으면 건너뜀 → 저장 때 409로 처리)
// onRemote(): 서버 내용으로 바꿨으니 표 화면을 새로 그리라는 신호. 돌려주는 adopt(서버 표)는 처음 받은 표를 "맞춰진 상태"로 기록한다
// onGone(공유 번호, 표 이름): 서버에 표가 없어짐(처음 공유한 사람이 지움)
const SAVE_DELAY = 800
const POLL_MS = 5000
const snapshot = (s) => JSON.stringify({ name: s.name, plan: s.plan })

export function useShareSync({ book, setBook, onRemote, onGone, toast }) {
  const active = book.sheets.find((s) => s.id === book.activeId)
  const sid = active?.shareId
  const synced = useRef({}) // 공유 번호 → 서버와 마지막으로 맞춘 내용
  const busy = useRef(false) // 저장 중
  const activeRef = useRef(active)
  const onRemoteRef = useRef(onRemote)
  const onGoneRef = useRef(onGone)
  useLayoutEffect(() => {
    activeRef.current = active
    onRemoteRef.current = onRemote
    onGoneRef.current = onGone
  })

  const setFromServer = (server) => {
    synced.current[server.id] = snapshot(server)
    setBook((b) => ({
      ...b,
      sheets: b.sheets.map((s) => (s.shareId === server.id ? { ...s, name: server.name, plan: server.plan, shareVersion: server.version } : s)),
    }))
  }
  const adopt = (server) => {
    synced.current[server.id] = snapshot(server)
  }

  // 고치면 저장
  useEffect(() => {
    if (!sid) return
    const now = snapshot(active)
    if (synced.current[sid] === undefined) synced.current[sid] = now // 이 화면에서 처음 본 공유 표: 지금 내용을 기준으로
    if (now === synced.current[sid]) return
    const t = setTimeout(async () => {
      if (busy.current) return // 앞 저장이 끝나면 버전이 바뀌어 다시 예약된다
      busy.current = true
      const cur = activeRef.current
      try {
        const r = await saveShare(sid, cur.shareVersion, cur.name, cur.plan)
        if (r.conflict) {
          setFromServer(r.sheet)
          onRemoteRef.current()
          toast({ body: '다른 사람이 먼저 고쳤어요. 새 내용을 불러왔어요', uniqueID: 'share-sync' })
        } else {
          synced.current[sid] = snapshot(cur)
          setBook((b) => ({ ...b, sheets: b.sheets.map((s) => (s.shareId === sid ? { ...s, shareVersion: r.sheet.version } : s)) }))
        }
      } catch (err) {
        if (err.status === 404) onGoneRef.current(sid, cur.name)
        else toast({ body: shareErrorText(err, '공유 표를 저장하지 못했어요'), uniqueID: 'share-sync' })
      } finally {
        busy.current = false
      }
    }, SAVE_DELAY)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 내용·버전이 바뀔 때만
  }, [sid, active?.name, active?.plan, active?.shareVersion])

  // 서버에서 가져오기
  useEffect(() => {
    if (!sid) return
    const pull = async () => {
      const cur = activeRef.current
      if (document.hidden || busy.current || cur?.shareId !== sid) return
      try {
        const server = await fetchShare(sid)
        if (!server) return onGoneRef.current(sid, cur.name) // 처음 공유한 사람이 지움
        const latest = activeRef.current
        const unsaved = snapshot(latest) !== synced.current[sid]
        if (server && server.version > (latest.shareVersion ?? 0) && !unsaved) {
          setFromServer(server)
          onRemoteRef.current()
        }
      } catch {
        // 잠깐 연결이 끊긴 것: 다음 차례에 다시
      }
    }
    pull()
    const timer = setInterval(pull, POLL_MS)
    window.addEventListener('focus', pull)
    document.addEventListener('visibilitychange', pull)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', pull)
      document.removeEventListener('visibilitychange', pull)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 공유 번호가 바뀔 때만
  }, [sid])

  return { adopt }
}
