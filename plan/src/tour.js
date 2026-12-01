// 사용법 안내의 단계와 말풍선 자리 계산 (화면은 Tour.jsx)
// 사용법 안내 (일정표 제목 옆 [?]). 화면의 버튼·칸을 순서대로 비추고 말풍선으로 설명한다. [이전]·[다음], ×·Esc로 닫기, ←·→ 키로도 넘긴다
// 비출 곳은 화면에 data-tour="이름"으로 표시해 둔다. 그 자리가 화면에 없으면 말풍선만 가운데에 띄운다
// 설명이 필요한 것만 (2026-12-01 사용자: 새 일정표·지우기·날짜·나라·PNG·표·메모·준비물은 보면 알아서 뺌)
export const TOUR_STEPS = [
  { target: 'tabs', title: '표 탭', text: '표를 여러 개 만들 수 있어요. 길게 누르면 이름을 바꿔요.' },
  { target: 'ai', title: 'AI로 일정 짜기', text: 'ChatGPT가 짜 준 일정을 붙여넣으면 표가 자동으로 채워져요.' },
  { target: 'storage', title: '블록 보관함', text: '블록을 만들어 표로 끌어다 놓으세요.' },
  { target: 'share', title: '공유 링크', text: '링크를 받은 사람과 같은 표를 함께 고칠 수 있어요.' },
  { target: 'to-map', title: '← 지도로', text: '지도에서 나라를 고르고 [계획 짜기]를 누르면 그 나라로 일정을 짜요.' },
]

export const BUBBLE_W = 320
export const GAP = 10 // 비춘 곳과 말풍선 사이
export const PAD = 6 // 비춘 곳 둘레 여백

// 말풍선 자리: 비춘 곳 아래에 공간이 있으면 아래, 없으면 위. 가로는 화면 밖으로 나가지 않게 (순수 계산, 시험은 tour.test.js)
export function bubblePlace(rect, view, bubbleH) {
  if (!rect) return { left: (view.w - BUBBLE_W) / 2, top: (view.h - bubbleH) / 2 }
  const left = Math.min(Math.max(8, rect.left), view.w - BUBBLE_W - 8)
  const below = rect.bottom + PAD + GAP
  const top = below + bubbleH <= view.h - 8 ? below : Math.max(8, rect.top - PAD - GAP - bubbleH)
  return { left, top }
}

