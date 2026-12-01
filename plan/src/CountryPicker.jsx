import { Selector } from '@astryxdesign/core/Selector'
import { AI_COUNTRIES } from './ai.js'

// 나라 고르기 칸 (일정표의 '나라', AI 선택 창이 같이 쓴다). 목록 = 상세 정보가 있는 나라 (여행 금지 제외)
// 하나만 고르므로 검색되는 드롭다운 하나로 (고른 나라가 칸 안에 보인다). value = 나라 key 또는 null, onChange(나라 { key, name, cities } 또는 null)
const OPTIONS = AI_COUNTRIES.map((c) => ({ value: c.key, label: c.name })).sort((a, b) => a.label.localeCompare(b.label, 'ko'))

export default function CountryPicker({ value, onChange, label = '나라', width = '100%' }) {
  return (
    <Selector
      label={label}
      placeholder="나라 고르기"
      options={OPTIONS}
      value={value ?? null}
      onChange={(key) => onChange(AI_COUNTRIES.find((c) => c.key === key) ?? null)}
      hasClear
      hasSearch
      searchPlaceholder="나라 검색 (예: 일본)"
      emptySearchText="고를 수 있는 나라가 아니에요"
      width={width}
    />
  )
}
