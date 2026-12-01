// 사용법 안내의 단계와 말풍선 자리 계산 (화면은 Tour.jsx)
// 사용법 안내 (일정표 제목 옆 [?]). 화면의 버튼·칸을 순서대로 비추고 말풍선으로 설명한다. [이전]·[다음], ×·Esc로 닫기, ←·→ 키로도 넘긴다
// 비출 곳은 화면에 data-tour="이름"으로 표시해 둔다. 그 자리가 화면에 없으면 말풍선만 가운데에 띄운다
export const TOUR_STEPS = [
  { target: 'tabs', title: '표 탭', text: '표를 여러 개 만들어 엑셀 시트처럼 오갈 수 있어요. 탭을 길게 누르면 표 이름을 바꿀 수 있고, 사람 아이콘이 붙은 표는 다른 사람과 공유 중인 표예요.' },
  { target: 'new-sheet', title: '+ 새 일정표', text: '빈 표를 하나 더 만들어요. 지금 표는 그대로 남아요.' },
  { target: 'delete-sheet', title: '이 표 지우기', text: '지금 보고 있는 표를 지워요. 내가 공유한 표를 지우면 같이 쓰는 모든 사람에게서 지워지고, 남이 공유해 준 표는 내 화면에서만 지워져요.' },
  { target: 'dates', title: '여행 날짜', text: '달력에서 출발일과 마지막 날을 고르면 그 날짜만큼 표가 생겨요(최대 30일). 날짜를 줄이면 사라지는 날의 블록은 보관함으로 옮겨요.' },
  { target: 'country', title: '나라', text: '여행할 나라를 고르면 그 나라에 가져가면 좋을 물품이 준비물에 들어가고, AI로 일정 짜기에도 미리 채워져요.' },
  { target: 'png', title: 'PNG로 저장', text: '지금 표를 그림 파일로 저장해요. 메신저로 보내거나 인쇄할 때 쓰세요.' },
  { target: 'share', title: '공유 링크', text: '링크를 만들어 복사해요. 링크를 받은 사람은 같은 표를 보고 고칠 수 있고, 고친 내용은 몇 초 안에 서로에게 반영돼요. 링크를 아는 사람은 누구나 고칠 수 있으니 보낼 사람만 골라 보내세요.' },
  { target: 'ai', title: 'AI로 일정 짜기', text: '도시·하고 싶은 것·일정 밀도를 고르면 ChatGPT가 일정을 짜 줘요. 답의 [복사]를 누르고 돌아와 [ChatGPT 답 붙여넣기]를 누르면 새 표에 블록으로 채워져요.' },
  { target: 'storage', title: '블록 보관함', text: '[+ 새 블록]으로 일정 블록(이름, 색)을 만들어요. 표에서 잠시 뺀 블록도 여기에 모여요. 블록을 표로 끌어다 놓으세요.' },
  { target: 'table', title: '일정표', text: '블록을 끌어 30분 단위로 옮기고, 블록 아래쪽 끝을 끌어 길이를 바꿔요. 겹치면 아래 블록이 자동으로 밀려요. 블록을 누르면 이름·색을 고칠 수 있고, 맨 아래 [+ 1시간]으로 표를 늘려요.' },
  { target: 'memo', title: '메모', text: '예약 번호, 숙소 주소처럼 표에 넣기 애매한 내용을 자유롭게 적어요.' },
  { target: 'packing', title: '준비물', text: '챙길 물건을 적고, 챙겼으면 눌러서 표시해요. 끌어서 순서를 바꿀 수 있어요.' },
  { target: 'to-map', title: '← 지도로', text: '세계지도로 돌아가요. 지도에서 나라를 누르고 [계획 짜기]를 누르면 그 나라로 일정표를 짤 수 있어요.' },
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

