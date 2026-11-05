// 화면 표시용 라벨 · 포맷 함수 모음 (백엔드 enum 과 이름을 맞춥니다)

export const SHIPMENT_STATUS = {
  REQUESTED: { label: '배차 대기', cls: 'bg-amber-100 text-amber-800 ring-amber-200' },
  ASSIGNED: { label: '배차 완료', cls: 'bg-indigo-100 text-indigo-800 ring-indigo-200' },
  IN_TRANSIT: { label: '운송 중', cls: 'bg-sky-100 text-sky-800 ring-sky-200' },
  COMPLETED: { label: '완료', cls: 'bg-emerald-100 text-emerald-800 ring-emerald-200' },
  CANCELED: { label: '취소', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
}

// 상태별 아이콘 색 (사이드바 · 숫자 판 · 탭에서 씀, 배지는 글자색을 따라감)
export const STATUS_COLOR = {
  REQUESTED: 'text-amber-600', ASSIGNED: 'text-indigo-600', DEPARTED: 'text-sky-600', PICKED_UP: 'text-violet-600',
  IN_TRANSIT: 'text-sky-600', COMPLETED: 'text-emerald-600', CANCELED: 'text-slate-500',
}

export const DISPATCH_STATUS = {
  ASSIGNED: { label: '배차 완료', cls: 'bg-indigo-100 text-indigo-800 ring-indigo-200' },
  DEPARTED: { label: '출발', cls: 'bg-sky-100 text-sky-800 ring-sky-200' },
  PICKED_UP: { label: '상차 완료', cls: 'bg-violet-100 text-violet-800 ring-violet-200' },
  COMPLETED: { label: '하차 완료', cls: 'bg-emerald-100 text-emerald-800 ring-emerald-200' },
  CANCELED: { label: '취소', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
}

export const VEHICLE_TYPES = [
  { value: 'CARGO', label: '카고' },
  { value: 'WING', label: '윙바디' },
  { value: 'REFRIGERATED', label: '냉동탑차' },
]
export const vehicleLabel = (v) => VEHICLE_TYPES.find((t) => t.value === v)?.label ?? '무관'

export const VEHICLE_STATUS = {
  AVAILABLE: { label: '운행 가능', cls: 'bg-emerald-100 text-emerald-800 ring-emerald-200' },
  MAINTENANCE: { label: '정비 중', cls: 'bg-amber-100 text-amber-800 ring-amber-200' },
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
  // 시각이 없는 날짜만 와도("2030-05-31", 면허 만료일 등) 읽을 수 있게 시각은 선택
  const m = String(s ?? '').match(/(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/)
  return m ? { y: m[1], M: Number(m[2]), d: m[3], h: m[4] ?? '00', mi: m[5] ?? '00' } : null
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

// "2026-11-04T15:43:00" → 밀리초 (서버 시각은 한국 시간 기준 문자열)
export const toMs = (s) => {
  const t = parseTime(s)
  return t ? new Date(Number(t.y), t.M - 1, Number(t.d), Number(t.h), Number(t.mi)).getTime() : null
}
// 경과 시간 → "2시간 10분", "45분", "방금"
export const elapsedText = (ms) => {
  const m = Math.floor(ms / 60000)
  if (m < 1) return '방금'
  if (m < 60) return `${m}분`
  const h = Math.floor(m / 60)
  return m % 60 ? `${h}시간 ${m % 60}분` : `${h}시간`
}
// 배차 대기인데 상차가 3시간 안으로 다가왔는지 (이미 지났어도 true)
export const pickupSoon = (status, pickupAt) => {
  if (status !== 'REQUESTED') return false
  const t = toMs(pickupAt)
  return t != null && t - Date.now() < 3 * 60 * 60 * 1000
}

// 상차일을 기사가 읽기 쉽게: "오늘" · "내일" · "모레" · 그 밖은 "11.28 (금)"
export const dayLabel = (s) => {
  const t = parseTime(s)
  if (!t) return { text: '-', near: false }
  const day = new Date(Number(t.y), t.M - 1, Number(t.d))
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diff = Math.round((day - today) / 86400000)
  const named = { 0: '오늘', 1: '내일', 2: '모레' }[diff]
  return { text: named ?? `${t.M}.${t.d} (${'일월화수목금토'[day.getDay()]})`, near: diff >= 0 && diff <= 1, today: diff === 0, past: diff < 0 }
}
// 상차 시각이 이미 지났는지 (배차 대기로 남은 오래된 요청 표시용)
export const pickupPassed = (pickupAt) => {
  const t = toMs(pickupAt)
  return t != null && t < Date.now()
}

// km당 단가 — 5km 미만 짧은 일은 단가가 부풀려 보여서 안 보여 줌 (10원 단위)
export const perKm = (fee, km) => (fee && Number(km) >= 5 ? Math.round(fee / Number(km) / 10) * 10 : null)

// 예상 운행 시간(어림): 처음 20km는 시내 시속 30km, 그 뒤는 시속 70km로 계산, 10분 단위
// 막힘 · 쉬는 시간 · 상하차 시간은 빠져 있음 → 화면에는 항상 "약"을 붙여 보여 줌
export const driveTime = (km) => {
  const k = Number(km)
  if (!k || k <= 0) return null
  const min = Math.max(10, Math.round(((Math.min(k, 20) / 30 + Math.max(k - 20, 0) / 70) * 60) / 10) * 10)
  const h = Math.floor(min / 60)
  const m = min % 60
  return `약 ${[h && `${h}시간`, m && `${m}분`].filter(Boolean).join(' ')}`
}

// 목록(페이지) 응답 방어: 서버가 data 를 비우거나 content 를 빼고 보내도 화면이 깨지지 않게
export const asPage = (d) => ({ page: 1, totalPages: 0, totalElements: 0, ...(d ?? {}), content: Array.isArray(d?.content) ? d.content : [] })

// 빈 입력은 null 로 (서버가 "값 없음"으로 받도록)
export const orNull = (v) => (v === '' || v == null ? null : v)

// 톤수 선택지 (운송 요청 · 차량 등록 공통)
export const TONNAGES = ['1', '1.4', '2.5', '3.5', '5', '8', '11', '25']
