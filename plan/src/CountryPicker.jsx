import { useMemo } from 'react'
import { Typeahead, TypeaheadItem, createStaticSource } from '@astryxdesign/core/Typeahead'
import { AI_COUNTRIES } from './ai.js'

// 나라 고르기 칸 (일정표의 '나라', AI 선택 창이 같이 쓴다). 목록 = 상세 정보가 있는 나라 (여행 금지 제외)
// value = 나라 key 또는 null, onChange(나라 { key, name, cities } 또는 null)
const ITEMS = AI_COUNTRIES.map((c) => ({ id: c.key, label: c.name, auxiliaryData: { country: c, keywords: [] } })).sort((a, b) =>
  a.label.localeCompare(b.label, 'ko'),
)

export default function CountryPicker({ value, onChange, label = '나라', width = '100%' }) {
  const source = useMemo(() => createStaticSource(ITEMS), [])
  return (
    <Typeahead
      label={label}
      placeholder="나라 검색 (예: 일본)"
      width={width}
      searchSource={source}
      debounceMs={0}
      hasEntriesOnFocus
      value={ITEMS.find((it) => it.id === value) ?? null}
      onChange={(item) => onChange(item?.auxiliaryData.country ?? null)}
      emptySearchText="고를 수 있는 나라가 아니에요"
      renderItem={(item) => <TypeaheadItem item={item} />}
    />
  )
}
