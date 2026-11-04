// 화면 표시용 라벨 · 포맷 함수 모음 (백엔드 enum 과 이름을 맞춥니다)

export const SHIPMENT_STATUS = {
  REQUESTED: { label: '배차 대기', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  ASSIGNED: { label: '배차 완료', cls: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
  IN_TRANSIT: { label: '운송 중', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
  COMPLETED: { label: '완료', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  CANCELED: { label: '취소', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
}

export const DISPATCH_STATUS = {
  ASSIGNED: { label: '배차 완료', cls: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
  DEPARTED: { label: '출발', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
  PICKED_UP: { label: '상차 완료', cls: 'bg-violet-50 text-violet-700 ring-violet-200' },
  COMPLETED: { label: '하차 완료', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  CANCELED: { label: '취소', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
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
  RETIRED: { label: '운행 중지', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
}

// 인증 상태 — 화면용(GET /api/verifications/me, /api/users/me): NOT_SUBMITTED · REJECTED · APPROVED · SUSPENDED
//            차량(vehicles.verificationStatus): NOT_APPROVED · APPROVED · SUSPENDED
export const VERIFY_STATUS = {
  NOT_SUBMITTED: { label: '인증 전', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  NOT_APPROVED: { label: '미승인', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  REJECTED: { label: '인증 거절', cls: 'bg-rose-50 text-rose-700 ring-rose-200' },
  APPROVED: { label: '인증 완료', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  SUSPENDED: { label: '정지', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
}

// 인증 항목 이름 (백엔드 CheckItem 과 같음)
export const CHECK_ITEM_LABEL = {
  IDENTITY: '본인인증',
  LICENSE: '운전면허',
  FREIGHT_CERT: '화물운송 자격',
  BUSINESS: '본인 사업자',
  CARRIER: '소속 운송사',
  VEHICLE: '차량',
}

export const CARGO_TYPES =['일반 화물', '팔레트', '박스', '가구 · 가전', '건축 자재', '냉장 식품', '냉동 식품', '파손 주의']

export const won = (n) => (n == null ? '-' : `${Number(n).toLocaleString('ko-KR')}원`)
export const num = (n, unit = '') => (n == null || n === '' ? '-' : `${Number(n).toLocaleString('ko-KR')}${unit}`)

// 숫자만 남기고 010-1111-1111 형식으로 바꿔 줌 (입력 중에도 자연스럽게)
export const phoneFormat = (v) => {
  const d = v.replace(/\D/g, '').slice(0, 11)
  if (d.length < 4) return d
  if (d.length < 7) return `${d.slice(0, 3)}-${d.slice(3)}`
  if (d.length < 11) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`
  return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`
}

// 영업용(노란 번호판)인지: 번호판 가운데 한글이 바 · 사 · 아 · 자 (운수사업) 또는 배 (택배)
// "경기12바3456" · "12바3456" · "123바4567" 모두 가능. 판단은 모양용이고, 실제 영업용 여부는 서버가 기관 데이터로 확인
export const isCommercialPlate = (plate) => {
  const m = String(plate ?? '').replace(/\s/g, '').match(/^(?:[가-힣]{2})?\d{2,3}([가-힣])\d{4}$/)
  return !!m && '바사아자배'.includes(m[1])
}

// 사업자등록번호 000-00-00000 (서버는 하이픈을 지우고 숫자 10자리로 비교)
export const bizFormat = (v) => {
  const d = String(v ?? '').replace(/\D/g, '').slice(0, 10)
  if (d.length < 4) return d
  if (d.length < 6) return `${d.slice(0, 3)}-${d.slice(3)}`
  return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`
}

// 서버 시간 문자열 "2026-11-03T15:45:03.594910" 을 직접 잘라서 씁니다.
// (new Date() 는 소수점 6자리 초를 브라우저마다 다르게 처리해서 시간이 안 나오는 경우가 있음)
const parseTime = (s) => {
  const m = String(s ?? '').match(/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/)
  return m ? { y: m[1], M: Number(m[2]), d: m[3], h: m[4], mi: m[5] } : null
}
export const dateTime = (s) => {
  const t = parseTime(s)
  return t ? `${t.M}.${t.d} ${t.h}:${t.mi}` : '-'
}
export const fullDate = (s) => {
  const t = parseTime(s)
  return t ? `${t.y}.${String(t.M).padStart(2, '0')}.${t.d}` : '-'
}

// "서울 강남구 테헤란로 1" → "서울 강남구" (카드에 짧게 보여줄 때)
export const shortAddr = (a) => (a ? a.split(' ').slice(0, 2).join(' ') : '-')
