import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Download, Share2 } from 'lucide-react'
import { DateRangeInput } from '@astryxdesign/core/DateRangeInput'
import { InternationalizationProvider } from '@astryxdesign/core/i18n'
import koKR from '@astryxdesign/core/locales/ko-KR.generated.js'
import { useToast } from '@astryxdesign/core/Toast'
import { TextArea } from '@astryxdesign/core/TextArea'
import { DEFAULT_DURATION, MAX_DAYS, MAX_END_HOUR } from './config.js'
import { placeBlock, resizeBlock, storeBlock, changeDays } from './schedule.js'
import { useBlockDrag } from './useBlockDrag.js'
import { useBlockResize } from './useBlockResize.js'
import { downloadPlanPng } from './exportPng.js'
import Timetable from './Timetable.jsx'
import Storage from './Storage.jsx'
import BlockCard from './BlockCard.jsx'
import BlockDialog from './BlockDialog.jsx'
import PackingList from './PackingList.jsx'
import PackDialog from './PackDialog.jsx'
import CountryPicker from './CountryPicker.jsx'
import { lastDayISO, daysBetween } from './time.js'
import { addItem, renameItem, removeItem, toggleItem, moveItem, addCountryItems } from './packing.js'

const GHOST_WIDTH = 140 // 끄는 동안 커서를 따라다니는 블록 너비 (px)

// 일정표 한 장 (엑셀의 시트 하나). 표를 바꾸면 부모(PlanPage)가 key를 바꿔 새로 그리고, initial로 그 표의 내용을 받는다
// 바뀔 때마다 onChange(표 내용)으로 알려서 부모가 저장한다. name은 PNG 파일 이름에 쓴다
// onAi: [AI로 일정 짜기] (블록 보관함 바로 위), onShare: 표 오른쪽 위 공유 아이콘 (isShared면 링크 복사만)
export default function PlanSheet({ initial: saved, name, onChange, onAi, onShare, isShared }) {
  const toast = useToast()
  const [startDate, setStartDate] = useState(saved.startDate)
  const [days, setDays] = useState(saved.days)
  const [memo, setMemo] = useState(saved.memo)
  const [country, setCountry] = useState(saved.country) // 나라 key (AI 선택 창에 미리 채운다)
  // 준비물 (표마다 따로). 고치기 창: null이면 닫힘, { item: null }이면 추가, { item }이면 고치기. n은 창을 새로 그리는 key
  const [packing, setPacking] = useState(saved.packing)
  const [packEditing, setPackEditing] = useState(null)
  const openPack = (item) => setPackEditing({ item, n: (packEditing?.n ?? 0) + 1 })
  const savePack = (text) => {
    const target = packEditing.item
    setPacking((list) => (target ? renameItem(list, target.id, text) : addItem(list, text)))
    setPackEditing(null)
  }
  // 블록과 표 끝 시간은 밀어내기 계산이 같이 바꾸므로 한 묶음으로 둔다
  const [sched, setSched] = useState({ blocks: saved.blocks, endHour: saved.endHour })
  const schedRef = useRef(sched) // 끌기를 시작한 뒤에도 놓는 순간의 최신 값으로 계산하려고
  useLayoutEffect(() => {
    schedRef.current = sched
  })
  const { blocks, endHour } = sched

  // 바뀔 때마다 부모에게 알려 자동 저장한다 (블록, 날짜, 메모)
  const onChangeRef = useRef(onChange)
  useLayoutEffect(() => {
    onChangeRef.current = onChange
  })
  useEffect(() => {
    onChangeRef.current({ startDate, days, endHour, memo, blocks, packing, country })
  }, [startDate, days, endHour, memo, blocks, packing, country])

  const setBlocks = (fn) => setSched((s) => ({ ...s, blocks: fn(s.blocks) }))

  // 표 끝(최대 오전 6:00)을 넘거나 날짜가 줄어 보관함으로 옮긴 블록이 있으면 알려 준다
  const tellStored = (ids, why) => {
    if (!ids.length) return
    const names = ids.map((id) => schedRef.current.blocks.find((b) => b.id === id)?.title).join(', ')
    toast({ body: `${names} · ${why} 보관함으로 옮겼어요`, uniqueID: 'plan-stored' })
  }

  // 블록 창: null이면 닫힘, { block: null }이면 새 블록, { block }이면 고치기. n은 열 때마다 창을 새로 그리는 key
  const [editing, setEditing] = useState(null)
  const openEditor = (block) => setEditing({ block, n: (editing?.n ?? 0) + 1 })
  const saveBlock = ({ title, color }) => {
    const target = editing.block
    setBlocks((bs) =>
      target
        ? bs.map((b) => (b.id === target.id ? { ...b, title, color } : b))
        : [...bs, { id: crypto.randomUUID(), title, color, day: null, start: null, duration: DEFAULT_DURATION }],
    )
    setEditing(null)
  }
  const deleteBlock = () => {
    setBlocks((bs) => bs.filter((b) => b.id !== editing.block.id))
    setEditing(null)
  }

  // 끌어다 놓기: 표의 하루 칸이면 30분 칸에 맞춰 놓고 아래 블록을 밀어낸다, 보관함이면 표에서 뺀다, 그 밖이면 취소
  const { drag, start: startDrag } = useBlockDrag({
    onClick: openEditor,
    onDrop: (id, target) => {
      const s = schedRef.current
      if (target?.kind === 'storage') return setSched({ ...s, blocks: storeBlock(s.blocks, id) })
      if (target?.kind !== 'day') return
      const r = placeBlock(s.blocks, id, target.day, target.start, s.endHour)
      setSched({ blocks: r.blocks, endHour: r.endHour })
      tellStored(r.stored, '하루 24시간을 넘어서')
    },
  })

  // 아래쪽 끝 끌기: 늘어나면 아래 블록이 밀리고, 줄어들면 그대로
  const { resize, start: startResize } = useBlockResize({
    onEnd: (id, duration) => {
      const s = schedRef.current
      const r = resizeBlock(s.blocks, id, duration, s.endHour)
      setSched({ blocks: r.blocks, endHour: r.endHour })
      tellStored(r.stored, '하루 24시간을 넘어서')
    },
  })

  // 끄는 동안, 손을 떼면 어떻게 될지 미리 보여 준다 (밀릴 블록은 흐리게, 옮기거나 늘리는 블록은 점선)
  const preview = useMemo(() => {
    if (resize) return resizeBlock(blocks, resize.id, resize.duration, endHour)
    if (drag?.target?.kind === 'day') return placeBlock(blocks, drag.id, drag.target.day, drag.target.start, endHour)
    return null
  }, [drag, resize, blocks, endHour])
  const shown = preview ?? sched
  const activeId = drag?.id ?? resize?.id
  const look = (b) => {
    if (!activeId) return null
    if (b.id === activeId) return preview ? 'moving' : 'lifted'
    const before = blocks.find((o) => o.id === b.id)
    return preview && before.start !== b.start ? 'pushed' : null
  }

  // 여행 날짜(며칠~며칠) → 출발일 + 며칠. 날이 줄면 사라지는 날의 블록은 보관함으로
  const changeRange = (range) => {
    if (!range) return
    const n = Math.min(MAX_DAYS, Math.max(1, daysBetween(range.start, range.end)))
    const r = changeDays(blocks, n)
    tellStored(r.stored, '날짜가 줄어서')
    setBlocks(() => r.blocks)
    setStartDate(range.start)
    setDays(n)
  }

  // 나라를 고르면 그 나라의 '가져가면 좋을 물품'을 준비물에 채운다 (이미 있는 것은 건너뜀)
  const pickCountry = (c) => {
    setCountry(c?.key ?? null)
    if (!c) return
    const next = addCountryItems(packing, c.items)
    if (next === packing) return
    setPacking(next)
    toast({ body: `${c.name}에 가져가면 좋을 물품 ${next.length - packing.length}개를 준비물에 넣었어요`, uniqueID: 'pack-country' })
  }

  const dragged = drag && blocks.find((b) => b.id === drag.id)

  return (
    <div style={{ cursor: drag ? 'grabbing' : resize ? 'ns-resize' : undefined }}>

      {/* 여행 날짜(며칠~며칠)와 나라, 오른쪽 끝에 PNG 저장·공유 아이콘. 날짜를 바꾸면 표가 바로 다시 그려진다
          아래 칸 배치(plan-body)와 같은 열을 써서, 아이콘이 표의 오른쪽 끝 바로 위에 온다 */}
      <div className="plan-top">
        <div className="plan-top-row">
          {/* 날짜 칸만 한국어로: "2026년 11월 13일" (기본은 영어 "November 13, 2026") */}
          <span data-tour="dates" style={{ display: 'inline-flex' }}>
          <InternationalizationProvider locale="ko-KR" messages={{ 'ko-KR': koKR }}>
            <DateRangeInput
              label={`여행 날짜 (${days}일)`}
              value={{ start: startDate, end: lastDayISO(startDate, days) }}
              onChange={changeRange}
              maxRangeSpan={MAX_DAYS}
              width={260}
            />
          </InternationalizationProvider>
          </span>
          <span data-tour="country" style={{ display: 'inline-flex' }}>
            <CountryPicker value={country} onChange={pickCountry} width={140} />
          </span>
          <span style={{ flex: 1 }} />
          {/* 아이콘 두 개는 서로 붙여서 (줄의 다른 칸 간격 12px보다 좁게) */}
          <span style={{ display: 'flex', gap: 2 }}>
          <span data-tour="png" style={{ display: 'inline-flex' }}>
          <IconButton label="PNG로 저장" tooltip="PNG로 저장" icon={<Download size={16} />} variant="ghost" size="sm" onClick={() => downloadPlanPng({ startDate, days, endHour, memo, blocks, packing }, name)} />
          </span>
          <span data-tour="share" style={{ display: 'inline-flex' }}>
          <IconButton label={isShared ? '공유 링크 복사' : '공유 링크 만들기'} tooltip={isShared ? '공유 링크 복사' : '공유 링크 만들기'} icon={<Share2 size={16} />} variant="ghost" size="sm" onClick={onShare} />
          </span>
          </span>
        </div>
      </div>

      <div className="plan-body">
        {/* 왼쪽: [AI로 일정 짜기], 그 아래 블록 보관함 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
          <div data-tour="ai">
            <Button label="AI로 일정 짜기" variant="secondary" width="100%" onClick={onAi} />
          </div>
          <Storage blocks={blocks} onNew={() => openEditor(null)} onEdit={openEditor} onDragStart={startDrag} isDropTarget={drag?.target?.kind === 'storage'} />
        </div>
        <Timetable
          startDate={startDate}
          days={days}
          endHour={shown.endHour}
          blocks={shown.blocks}
          look={look}
          onDragStart={startDrag}
          onResizeStart={startResize}
          onEdit={openEditor}
          onAddHour={() => setSched((s) => ({ ...s, endHour: Math.min(MAX_END_HOUR, s.endHour + 1) }))}
        />
        {/* 오른쪽: 메모, 그 아래 준비물 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
          <aside className="plan-box" data-tour="memo">
            <TextArea label="메모" placeholder="예약 번호, 숙소 등 자유롭게" value={memo} onChange={setMemo} rows={10} />
          </aside>
          <PackingList
            items={packing}
            onAdd={() => openPack(null)}
            onEdit={openPack}
            onDelete={(id) => setPacking((list) => removeItem(list, id))}
            onToggle={(id) => setPacking((list) => toggleItem(list, id))}
            onMove={(id, index) => setPacking((list) => moveItem(list, id, index))}
          />
        </div>
      </div>

      {/* 끄는 동안 커서를 따라다니는 블록 (마우스 이벤트는 그 아래로 통과) */}
      {dragged && (
        <div style={{ position: 'fixed', left: drag.x - GHOST_WIDTH / 2, top: drag.y - drag.offsetY, width: GHOST_WIDTH, pointerEvents: 'none', opacity: 0.85, zIndex: 20 }}>
          <BlockCard block={dragged} style={{ boxShadow: '0 4px 12px rgba(0,0,0,0.2)' }} />
        </div>
      )}

      {packEditing && <PackDialog key={packEditing.n} item={packEditing.item} onSave={savePack} onClose={() => setPackEditing(null)} />}

      {editing && (
        <BlockDialog key={editing.n} isOpen block={editing.block} onSave={saveBlock} onDelete={deleteBlock} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}
