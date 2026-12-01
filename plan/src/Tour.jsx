import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { COLOR, CARD } from '../../shared/tokens.js'
import { TOUR_STEPS, BUBBLE_W, PAD, bubblePlace } from './tour.js'

// 사용법 안내 (일정표 제목 옆 [?]). 화면의 버튼·칸을 순서대로 비추고 말풍선으로 설명한다. [이전]·[다음], ×·Esc로 닫기, ←·→ 키로도 넘긴다
// 비출 곳은 화면에 data-tour="이름"으로 표시해 둔다. 그 자리가 화면에 없으면 말풍선만 가운데에 띄운다
export default function Tour({ onClose }) {
  const [i, setI] = useState(0)
  const [rect, setRect] = useState(null)
  const [bubbleH, setBubbleH] = useState(160)
  const step = TOUR_STEPS[i]
  const last = i === TOUR_STEPS.length - 1

  // 비출 곳의 위치. 스크롤·창 크기가 바뀌면 다시 잰다
  const measure = useCallback(() => {
    const el = document.querySelector(`[data-tour="${step.target}"]`)
    const r = el?.getBoundingClientRect()
    setRect(r && r.width ? { left: r.left, top: r.top, width: r.width, height: r.height, bottom: r.bottom } : null)
  }, [step.target])
  useLayoutEffect(() => {
    document.querySelector(`[data-tour="${step.target}"]`)?.scrollIntoView({ block: 'center', inline: 'nearest' })
    measure()
  }, [measure, step.target])
  useEffect(() => {
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true) // 일정표 화면은 안쪽 상자가 스크롤된다 (capture로 받기)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [measure])

  const go = (d) => setI((n) => Math.min(TOUR_STEPS.length - 1, Math.max(0, n + d)))
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const pos = bubblePlace(rect, { w: window.innerWidth, h: window.innerHeight }, bubbleH)

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 50 }} onClick={onClose}>
      {/* 비춘 곳: 둘레만 밝게 두고 나머지 화면은 어둡게 (큰 그림자로) */}
      {rect ? (
        <div
          style={{
            position: 'fixed',
            left: rect.left - PAD,
            top: rect.top - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
            borderRadius: 8,
            boxShadow: `0 0 0 3px ${COLOR.primary}, 0 0 0 9999px rgba(16, 24, 40, 0.45)`,
            pointerEvents: 'none',
            transition: 'all 0.2s',
          }}
        />
      ) : (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(16, 24, 40, 0.45)' }} />
      )}

      {/* 말풍선 */}
      <div
        role="dialog"
        aria-label={`사용 방법 ${i + 1}/${TOUR_STEPS.length}: ${step.title}`}
        ref={(el) => el && el.offsetHeight !== bubbleH && setBubbleH(el.offsetHeight)}
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'fixed',
          left: pos.left,
          top: pos.top,
          width: BUBBLE_W,
          maxWidth: 'calc(100vw - 16px)',
          background: COLOR.surface,
          borderRadius: CARD.radius,
          boxShadow: CARD.shadowStrong,
          padding: '12px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          transition: 'top 0.2s, left 0.2s',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <b style={{ flex: 1, fontSize: 15 }}>{step.title}</b>
          <span style={{ fontSize: 12, color: COLOR.textSub }}>
            {i + 1} / {TOUR_STEPS.length}
          </span>
          <Button label="사용 방법 닫기" variant="ghost" size="sm" onClick={onClose}>×</Button>
        </div>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: COLOR.text }}>{step.text}</p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button label="이전" variant="secondary" size="sm" isDisabled={i === 0} onClick={() => go(-1)} />
          {last ? <Button label="끝내기" variant="primary" size="sm" onClick={onClose} /> : <Button label="다음" variant="primary" size="sm" onClick={() => go(1)} />}
        </div>
      </div>
    </div>
  )
}
