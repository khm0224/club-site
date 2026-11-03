// 화면 표시용 라벨 · 포맷 함수 모음 (백엔드 enum 과 이름을 맞춥니다)

export const SHIPMENT_STATUS = {
  REQUESTED: { label: '배차 대기', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  ASSIGNED: { label: '배차 완료', cls: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
  IN_TRANSIT: { label: '운송 중', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
  COMPLETED: { label: '완료', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  CANCELED: { label: '취소', cls: 'bg-slate-100 text-slate-500 ring-slate-200' },
}

export const DISPATCH_STATUS = {
  ASSIGNED: { label: '배차 완료', cls: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
  DEPARTED: { label: '출발', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
  PICKED_UP: { label: '상차 완료', cls: 'bg-violet-50 text-violet-700 ring-violet-200' },
  COMPLETED: { label: '하차 완료', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  CANCELED: { label: '취소', cls: 'bg-slate-100 text-slate-500 ring-slate-200' },
}

export const VEHICLE_TYPES = [
  { value: 'CARGO', label: '카고' },
  { value: 'WING', label: '윙바디' },
  { value: 'REFRIGERATED', label: '냉동탑차' },
]
export const vehicleLabel = (v) => VEHICLE_TYPES.find((t) => t.value === v)?.label ?? '무관'

export const VEHICLE_STATUS = {
  AVAILABLE: { label: '운행 가능', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  MAINTENANCE: { label: '정비 중', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  RETIRED: { label: '운행 중지', cls: 'bg-slate-100 text-slate-500 ring-slate-200' },
}

export const CARGO_TYPES = ['일반 화물', '팔레트', '박스', '가구 · 가전', '건축 자재', '냉장 식품', '냉동 식품', '파손 주의']

export const won = (n) => (n == null ? '-' : `${Number(n).toLocaleString('ko-KR')}원`)
export const num = (n, unit = '') => (n == null || n === '' ? '-' : `${Number(n).toLocaleString('ko-KR')}${unit}`)

export const dateTime = (s) => {
  if (!s) return '-'
  const d = new Date(s)
  return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
export const fullDate = (s) => {
  if (!s) return '-'
  const d = new Date(s)
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}

// "서울 강남구 테헤란로 1" → "서울 강남구" (카드에 짧게 보여줄 때)
export const shortAddr = (a) => (a ? a.split(' ').slice(0, 2).join(' ') : '-')
