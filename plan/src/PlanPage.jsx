import { useEffect, useRef, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Heading } from '@astryxdesign/core/Heading'
import { TabList, Tab } from '@astryxdesign/core/TabList'
import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { todayISO } from './time.js'
import { loadBook, saveBook, newSheet, openWithCountry, dropShared } from './persist.js'
import PlanSheet from './PlanSheet.jsx'
import Tour from './Tour.jsx'
import AiDialog from './AiDialog.jsx'
import PackDialog from './PackDialog.jsx'
import { clampText } from './packing.js'
import AiPasteBar from './AiPasteBar.jsx'
import { createShare, fetchShare, deleteShare, shareLink, shareIdFromHash, shareErrorText } from './share.js'
import { useShareSync } from './useShareSync.js'
import { buildChatGptUrl, parsePlan, planToTable, AI_COUNTRIES } from './ai.js'
import { CHATGPT_URL } from './config.js'
import { useToast } from '@astryxdesign/core/Toast'
import { Users } from 'lucide-react'
import { Icon } from '@astryxdesign/core/Icon'
import './plan.css'
import { COLOR, cardStyle } from '../../shared/tokens.js'
import AppBrand, { ToolbarDivider } from '../../shared/AppBrand.jsx'

// 일정표 짜기 (plan) — 지도와 따로 쓰는 전체 화면. 기획은 PLANNING_plan.md
// map 코드를 가져다 쓸 수는 있지만, map이 plan을 가져다 쓰지는 않는다 (plan을 떼어 내도 map은 그대로 동작)
// 엑셀 시트처럼 표를 여러 개 두고 탭으로 오간다. [+ 새 일정표]는 지우지 않고 '표 N'을 새로 만든다
const countryFromHash = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('country')

export default function PlanPage() {
  // 처음 열 때 브라우저에 저장된 표들을 불러온다 (없으면 빈 '표 1')
  // 지도의 [계획 짜기]로 왔으면(#/plan?country=…) 그 나라를 표에 넣는다
  const [book, setBook] = useState(() => {
    const key = countryFromHash()
    const items = AI_COUNTRIES.find((c) => c.key === key)?.items
    return openWithCountry(loadBook(window.localStorage, todayISO()), key, todayISO(), undefined, items)
  })
  useEffect(() => {
    if (countryFromHash()) window.history.replaceState(null, '', '#/plan') // 새로고침해도 다시 만들지 않게
  }, [])
  const active = book.sheets.find((s) => s.id === book.activeId)
  const toast = useToast()

  // 표 화면을 새로 그리는 번호: 다른 사람이 고친 내용을 받으면 올린다 (표 화면은 처음 받은 내용으로 그려지므로)
  const [rev, setRev] = useState(0)
  const bump = () => setRev((r) => r + 1)

  // 링크로 공유한 표 (PLANNING_v2.md 5장): 공유 중인 표는 고치면 서버에 저장하고, 몇 초마다 새 내용을 가져온다
  // 처음 공유한 사람이 표를 지웠으면 내 탭에서도 뺀다
  const onGone = (sid, name) => {
    setBook((b) => dropShared(b, sid, todayISO()))
    bump()
    toast({ body: `공유한 사람이 '${name}' 표를 지웠어요`, uniqueID: 'share-gone' })
  }
  const { adopt } = useShareSync({ book, setBook, onRemote: bump, onGone, toast })

  // 공유 링크로 왔으면(#/plan/s/번호) 그 표를 탭으로 추가한다 (이미 있으면 그 탭으로)
  useEffect(() => {
    const id = shareIdFromHash(window.location.hash)
    if (!id) return
    window.history.replaceState(null, '', '#/plan')
    fetchShare(id)
      .then((server) => {
        if (!server) return toast({ body: '공유된 표를 찾지 못했어요. 링크를 확인해 주세요', uniqueID: 'share-open' })
        adopt(server)
        setBook((b) => {
          const have = b.sheets.find((s) => s.shareId === id)
          if (have) return { ...b, activeId: have.id }
          const sheet = { id: crypto.randomUUID(), name: server.name, plan: server.plan, shareId: id, shareVersion: server.version }
          return { sheets: [...b.sheets, sheet], activeId: sheet.id }
        })
        bump()
        toast({ body: `공유된 표 '${server.name}'을(를) 열었어요. 고치면 같이 쓰는 사람에게도 반영돼요`, uniqueID: 'share-open' })
      })
      .catch((err) => toast({ body: shareErrorText(err, '공유된 표를 불러오지 못했어요'), uniqueID: 'share-open' }))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 열 때 한 번
  }, [])

  // [공유 링크]: 처음이면 서버에 올리고, 링크를 복사한다
  const shareActive = async () => {
    try {
      let id = active.shareId
      if (!id) {
        const server = await createShare(active.name, active.plan)
        adopt(server)
        id = server.id
        // shareOwner: 처음 공유한 사람 표시(열쇠). 이 브라우저에만 저장되고, 이 표를 지우면 모두에게서 지워진다
        setBook((b) => ({ ...b, sheets: b.sheets.map((s) => (s.id === active.id ? { ...s, shareId: id, shareVersion: server.version, shareOwner: server.ownerKey } : s)) }))
      }
      const link = shareLink(id)
      const copied = await navigator.clipboard?.writeText(link).then(() => true, () => false)
      toast({
        body: copied ? '링크를 복사했어요. 링크를 아는 사람은 누구나 이 표를 보고 고칠 수 있어요' : `이 링크를 보내 주세요: ${link}`,
        autoHideDuration: 8000,
        uniqueID: 'share-link',
      })
    } catch (err) {
      toast({ body: shareErrorText(err, '공유 링크를 만들지 못했어요'), autoHideDuration: 8000, uniqueID: 'share-link' })
    }
  }

  // 바뀔 때마다 자동 저장 (표 목록, 지금 보는 표, 각 표의 블록·날짜·메모)
  useEffect(() => {
    saveBook(window.localStorage, book)
  }, [book])

  const select = (id) => setBook((b) => ({ ...b, activeId: id }))
  const updateActive = (plan) => setBook((b) => ({ ...b, sheets: b.sheets.map((s) => (s.id === b.activeId ? { ...s, plan } : s)) }))
  const addSheet = () =>
    setBook((b) => {
      const sheet = newSheet(b.sheets, todayISO())
      return { sheets: [...b.sheets, sheet], activeId: sheet.id }
    })

  // [AI로 일정 짜기] (PLANNING_AI.md): 선택 창 → 질문 복사 + ChatGPT 창 → [ChatGPT 답 붙여넣기] → 새 표
  const [isAiOpen, setAiOpen] = useState(false)
  const [aiBar, setAiBar] = useState(null) // null이면 붙여넣기 줄 숨김, { blocked, long }이면 보임
  const [aiSkipped, setAiSkipped] = useState(null) // 방금 만든 AI 표의 못 읽은 줄 { sheetId, lines } (저장 안 함)
  const askAi = (prompt) => {
    setAiOpen(false)
    // 누른 순간 복사와 창 열기를 같이 시작한다 (복사를 기다린 뒤 열면 팝업 차단에 걸릴 수 있다)
    navigator.clipboard?.writeText(prompt).catch(() => {})
    const url = buildChatGptUrl(prompt)
    const narrow = window.innerWidth < 768 // 휴대폰: 새 탭
    const w = Math.round(window.screen.availWidth / 2)
    const h = Math.round(window.screen.availHeight / 2)
    const left = (window.screen.availLeft ?? 0) + window.screen.availWidth - w // 화면 오른쪽 위, 1/4 크기
    const top = window.screen.availTop ?? 0
    const win = window.open(url ?? CHATGPT_URL, narrow ? '_blank' : 'chatgpt', narrow ? undefined : `popup,width=${w},height=${h},left=${left},top=${top}`)
    setAiBar({ blocked: !win, long: !url })
  }
  const pasteAi = (text) => {
    const made = planToTable(parsePlan(text), book.sheets, active.plan)
    if (!made) {
      toast({ body: '일정을 찾지 못했어요. ChatGPT 답의 [복사] 버튼으로 복사했는지 확인해 주세요', uniqueID: 'ai-paste' })
      return
    }
    const prevId = book.activeId
    setBook((b) => ({ sheets: [...b.sheets, made.sheet], activeId: made.sheet.id }))
    setAiBar(null)
    setAiSkipped({ sheetId: made.sheet.id, lines: made.skipped })
    // [되돌리기]: 새 표를 지우고 원래 보던 표로
    let dismiss = () => {}
    const undo = () => {
      setBook((b) => {
        const sheets = b.sheets.filter((x) => x.id !== made.sheet.id)
        return { sheets, activeId: sheets.some((x) => x.id === prevId) ? prevId : sheets.at(-1).id }
      })
      dismiss()
    }
    const more = [made.extended && `며칠을 ${made.sheet.plan.days}일로 늘렸어요`, made.stored && `${made.stored}개는 보관함에 넣었어요`].filter(Boolean)
    dismiss = toast({
      body: [`일정 ${made.count}개를 채웠어요`, ...more].join(' · '),
      endContent: <Button label="되돌리기" size="sm" variant="secondary" onClick={undo} />,
      autoHideDuration: 10000,
      uniqueID: 'ai-paste',
    })
  }
  // AI 안내 띠 닫기 (표마다 저장)
  const closeAiNote = () => setBook((b) => ({ ...b, sheets: b.sheets.map((x) => (x.id === b.activeId ? { ...x, aiNote: false } : x)) }))
  const skipped = aiSkipped?.sheetId === active.id ? aiSkipped.lines : []

  // 표 이름 바꾸기: 탭을 길게(0.5초) 누르면 창이 열린다. 1~20자 (준비물 창을 같이 쓴다)
  const [renaming, setRenaming] = useState(null) // 이름을 바꿀 표 id
  const pressTimer = useRef(null)
  const cancelPress = () => clearTimeout(pressTimer.current)
  const longPress = (id) => ({
    onPointerDown: () => {
      cancelPress()
      pressTimer.current = setTimeout(() => setRenaming(id), 500)
    },
    onPointerUp: cancelPress,
    onPointerLeave: cancelPress,
    onPointerCancel: cancelPress,
    onContextMenu: (e) => e.preventDefault(), // 휴대폰에서 길게 누를 때 뜨는 메뉴 막기
  })
  const renamingSheet = book.sheets.find((s) => s.id === renaming)
  const rename = (name) => {
    setBook((b) => ({ ...b, sheets: b.sheets.map((x) => (x.id === renaming ? { ...x, name: clampText(name.trim()) } : x)) }))
    setRenaming(null)
  }

  // 사용 방법 안내 (제목 옆 [?])
  const [isTourOpen, setTourOpen] = useState(false)

  // [이 표 지우기]: 확인 창 뒤 지금 표를 지우고 옆 표로 (표가 하나뿐이면 지울 수 없다)
  const [isDeleteOpen, setDeleteOpen] = useState(false)
  // 처음 공유한 사람(shareOwner)이 지우면 서버에서도 지워 모두에게서 없어진다. 같이 쓰는 사람은 내 화면에서만
  const deleteActive = async () => {
    if (active.shareOwner) {
      try {
        await deleteShare(active.shareId, active.shareOwner)
      } catch (err) {
        setDeleteOpen(false)
        return toast({ body: shareErrorText(err, '표를 지우지 못했어요'), uniqueID: 'share-delete' })
      }
    }
    setBook((b) => {
      const i = b.sheets.findIndex((s) => s.id === b.activeId)
      const sheets = b.sheets.filter((s) => s.id !== b.activeId)
      return { sheets, activeId: sheets[Math.max(0, i - 1)].id }
    })
    setDeleteOpen(false)
  }

  return (
    <div style={{ position: 'fixed', inset: 0, overflowY: 'auto', background: COLOR.surface }}>
      {/* 머리말: 지도 화면 툴바와 같은 흰 카드 — 앱 이름 | 일정표 짜기 … ← 지도로 */}
      <header style={{ ...cardStyle, display: 'flex', alignItems: 'center', gap: 8, margin: '12px 16px 0', padding: 6 }}>
        <AppBrand />
        <ToolbarDivider />
        <Heading level={1} style={{ fontSize: 17, margin: '0 4px' }}>일정표 짜기</Heading>
        {/* 사용 방법 안내: 회색 동그라미 [?] */}
        <button
          type="button"
          aria-label="사용 방법 보기"
          title="사용 방법"
          onClick={() => setTourOpen(true)}
          style={{ width: 22, height: 22, borderRadius: '50%', border: 'none', background: COLOR.borderStrong, color: COLOR.surface, fontWeight: 700, fontSize: 13, lineHeight: '22px', padding: 0, cursor: 'pointer' }}
        >
          ?
        </button>
        <span style={{ flex: 1 }} />
        <span data-tour="to-map" style={{ display: 'inline-flex' }}>
          <Button label="← 지도로" href="#/" variant="secondary" size="sm" />
        </span>
      </header>

      {/* 표 탭 (엑셀 시트처럼): 표 1, 표 2 … (길게 누르면 이름 바꾸기) + 새 일정표, 이 표 지우기 */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: '8px 16px 0' }}>
        <div data-tour="tabs" style={{ display: 'inline-flex', minWidth: 0, maxWidth: '100%' }}>
        <TabList value={book.activeId} onChange={select} role="tablist" aria-label="일정표 목록" size="sm">
          {/* 공유 중인 표는 이름 앞에 '같이 쓰는 표' 아이콘(사람 두 명). 표 오른쪽 위 공유 버튼(Share2)과는 다른 모양 */}
          {book.sheets.map((s) => <Tab key={s.id} value={s.id} label={s.name} icon={s.shareId ? <Users size={14} aria-label="공유 중" /> : undefined} {...longPress(s.id)} />)}
        </TabList>
        </div>
        <span data-tour="new-sheet" style={{ display: 'inline-flex' }}>
          <Button label="+ 새 일정표" variant="secondary" size="sm" onClick={addSheet} />
        </span>
        <span data-tour="delete-sheet" style={{ display: 'inline-flex' }}>
          <Button label="이 표 지우기" variant="ghost" size="sm" isDisabled={book.sheets.length < 2} onClick={() => setDeleteOpen(true)} />
        </span>
      </div>

      {aiBar && <AiPasteBar state={aiBar} onPaste={pasteAi} onClose={() => setAiBar(null)} />}

      {/* AI가 만든 표: 안내 띠 + 못 읽은 줄 */}
      {active.aiNote && (
        <div role="note" style={{ display: 'flex', alignItems: 'flex-start', gap: 8, margin: '8px 16px 0', padding: '8px 12px', borderRadius: 6, background: COLOR.noticeBg, border: `1px solid ${COLOR.noticeBorder}`, fontSize: 13 }}>
          <Icon icon="info" size="sm" color="accent" />
          <div style={{ flex: 1 }}>
            AI가 만든 초안이에요. 영업시간·위치는 꼭 확인하세요
            {skipped.length > 0 && (
              <details style={{ marginTop: 4, color: COLOR.textSub }}>
                <summary style={{ cursor: 'pointer' }}>{skipped.length}줄은 읽지 못했어요 (펼쳐 보기)</summary>
                <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                  {skipped.map((line, i) => <li key={i}>{line}</li>)}
                </ul>
              </details>
            )}
          </div>
          <Button label="안내 닫기" variant="ghost" size="sm" onClick={closeAiNote}>×</Button>
        </div>
      )}

      {/* 표를 바꾸거나 다른 사람이 고친 내용을 받으면 key가 바뀌어 그 내용으로 새로 그린다 */}
      <PlanSheet key={`${active.id}-${rev}`} initial={active.plan} name={active.name} onChange={updateActive} onAi={() => setAiOpen(true)} onShare={shareActive} isShared={!!active.shareId} />

      {/* 표나 표의 나라가 바뀌면 창을 새로 그려 나라를 다시 미리 채운다 */}
      <AiDialog key={`${active.id}-${active.plan.country}`} isOpen={isAiOpen} plan={active.plan} onAsk={askAi} onClose={() => setAiOpen(false)} />

      {renamingSheet && (
        <PackDialog item={{ text: renamingSheet.name }} title="표 이름 바꾸기" label="표 이름" placeholder="예: 오사카 여행" onSave={rename} onClose={() => setRenaming(null)} />
      )}

      {isTourOpen && <Tour onClose={() => setTourOpen(false)} />}

      <AlertDialog
        isOpen={isDeleteOpen}
        onOpenChange={setDeleteOpen}
        title={`${active.name}을(를) 지울까요?`}
        description={
          active.shareOwner
            ? '내가 공유한 표예요. 지우면 같이 쓰는 모든 사람에게서도 지워져요. 되돌릴 수 없어요.'
            : active.shareId
              ? '내 화면에서만 지워져요. 같이 쓰는 사람에게는 그대로 남아요.'
              : '이 표의 블록, 날짜, 메모가 모두 지워져요. 되돌릴 수 없어요.'
        }
        actionLabel="지우기"
        onAction={deleteActive}
      />
    </div>
  )
}
