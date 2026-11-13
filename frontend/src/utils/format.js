// 화면 표시용 라벨 · 포맷 함수 모음 (백엔드 enum 과 이름을 맞춥니다). 라벨은 이 파일 한 곳에서만 관리 (2차_내용 0-1 원칙 4)

// ===== ver18 코드 → 화면 라벨 (2차_내용 0-4 표). DB · API 는 영어 코드, 화면은 여기 라벨만 씁니다 =====
// 목록은 { value, label } 배열 (드롭다운 · 탭), xxxLabel(v) 는 한 값의 라벨

// 상태 표: label = 배지 글자, dot = 배지 앞 작은 점 색, icon = 상태 아이콘(ui.jsx StatusIcon) 키
// 같은 코드라도 요청 · 배차에서 뜻이 다름 (요청 PICKED_UP = 운송 중 트럭, 배차 PICKED_UP = 상차 완료 상자)
export const SHIPMENT_STATUS = {
  REQUESTED: { label: '배차 대기', dot: 'bg-amber-500', icon: 'REQUESTED' },
  ASSIGNED: { label: '배차 완료', dot: 'bg-indigo-500', icon: 'ASSIGNED' },
  PICKED_UP: { label: '운송 중', dot: 'bg-sky-500', icon: 'IN_TRANSIT' },
  DELIVERED: { label: '하차 완료', dot: 'bg-teal-500', icon: 'DELIVERED' },
  COMPLETED: { label: '완료', dot: 'bg-emerald-500', icon: 'COMPLETED' },
  CANCELLED: { label: '취소', dot: 'bg-slate-400', icon: 'CANCELLED' },
}

export const ASSIGNMENT_STATUS = {
  PENDING: { label: '수락 대기', dot: 'bg-amber-500', icon: 'REQUESTED' },
  ACCEPTED: { label: '배차 확정', dot: 'bg-indigo-500', icon: 'ASSIGNED' },
  DEPARTED: { label: '출발', dot: 'bg-sky-500', icon: 'DEPARTED' },
  PICKED_UP: { label: '상차 완료', dot: 'bg-violet-500', icon: 'PICKED_UP' },
  DELIVERED: { label: '하차 완료', dot: 'bg-teal-500', icon: 'DELIVERED' },
  COMPLETED: { label: '완료', dot: 'bg-emerald-500', icon: 'COMPLETED' },
  REJECTED: { label: '거절', dot: 'bg-rose-400', icon: 'CANCELLED' },
  CANCELLED: { label: '취소', dot: 'bg-slate-400', icon: 'CANCELLED' },
}

export const APPLICATION_STATUS = {
  PENDING: { label: '검토 중', dot: 'bg-amber-500', icon: 'REQUESTED' },
  SELECTED: { label: '선정', dot: 'bg-indigo-500', icon: 'ASSIGNED' },
  REJECTED: { label: '거절', dot: 'bg-rose-400', icon: 'CANCELLED' },
  WITHDRAWN: { label: '철회', dot: 'bg-slate-400', icon: 'CANCELLED' },
  CANCELLED: { label: '배차 취소됨', dot: 'bg-slate-400', icon: 'CANCELLED' },
}

export const SETTLEMENT_STATUS = {
  PENDING: { label: '정산 대기', dot: 'bg-amber-500' },
  CONFIRMED: { label: '금액 확정', dot: 'bg-indigo-500' },
  PAID: { label: '지급 완료', dot: 'bg-emerald-500' },
  ON_HOLD: { label: '보류', dot: 'bg-rose-400' },
  CANCELLED: { label: '취소', dot: 'bg-slate-400' },
}

// 상태 아이콘 키별 색 (사이드바 · 숫자 판 · 탭 · 배지 아이콘). 키는 위 표의 icon 값
export const STATUS_COLOR = {
  REQUESTED: 'text-amber-600', ASSIGNED: 'text-indigo-600', DEPARTED: 'text-sky-600', PICKED_UP: 'text-violet-600',
  IN_TRANSIT: 'text-sky-600', DELIVERED: 'text-teal-600', COMPLETED: 'text-emerald-600', CANCELLED: 'text-slate-500',
}
/** 요청 상태 코드 → 아이콘 키 (PICKED_UP 은 트럭 그림) */
export const shipmentIcon = (status) => SHIPMENT_STATUS[status]?.icon ?? status

const labelOf = (list) => (v, empty = '-') => list.find((t) => t.value === v)?.label ?? (v == null ? empty : v)
const toList = (table) => Object.entries(table).map(([value, t]) => ({ value, label: t.label }))
export const shipmentStatusLabel = labelOf(toList(SHIPMENT_STATUS))
export const assignmentStatusLabel = labelOf(toList(ASSIGNMENT_STATUS))

// 차종 5개. 요청은 null = 무관. hint = 고를 때 보조 설명
export const VEHICLE_TYPES = [
  { value: 'CARGO', label: '카고', hint: '적재함 위가 열린 기본 화물차' },
  { value: 'BOX', label: '탑차', hint: '지붕 · 옆면이 막힌 상자형' },
  { value: 'WING_BODY', label: '윙바디', hint: '옆면이 날개처럼 열림' },
  { value: 'REFRIGERATED', label: '냉장탑차', hint: '0~10℃' },
  { value: 'FREEZER', label: '냉동탑차', hint: '영하, 냉장도 가능' },
]
// 요청의 차종은 null = 무관
export const vehicleLabel = (v) => (v == null ? '무관' : labelOf(VEHICLE_TYPES)(v))
// 온도 관리 차 (냉장 · 냉동) - 아이콘 색 구분용
export const isColdVehicle = (v) => v === 'REFRIGERATED' || v === 'FREEZER'

export const VEHICLE_STATUS = {
  AVAILABLE: { label: '운행 가능', dot: 'bg-emerald-500' },
  MAINTENANCE: { label: '정비 중', dot: 'bg-amber-500' },
  INACTIVE: { label: '운행 중지', dot: 'bg-slate-400' },
}

// 요청 톤수 10개 (필수, 무관 없음 · shipments.required_tonnage). 차량 등록도 이 눈금으로 고름
export const TONNAGES = ['1', '1.4', '2.5', '3.5', '5', '8', '11', '14', '18', '25']

export const CARGO_TYPES = [
  { value: 'GENERAL_GOODS', label: '일반 공산품 · 부품' },
  { value: 'FOOD_AGRI', label: '식품 · 농산물' },
  { value: 'CONSTRUCTION', label: '건축자재 · 철강' },
  { value: 'FURNITURE_APPLIANCE', label: '가구 · 가전' },
  { value: 'PACKAGED_MACHINERY', label: '포장된 기계 · 부품' },
  { value: 'HOUSEHOLD', label: '생활용품 · 잡화' },
  { value: 'OTHER', label: '기타' },
]
export const cargoTypeLabel = labelOf(CARGO_TYPES)

export const PACKAGING_TYPES = [
  { value: 'PALLET', label: '팔레트' },
  { value: 'BOX', label: '박스' },
  { value: 'BUNDLE', label: '묶음' },
  { value: 'SACK', label: '포대' },
  { value: 'TON_BAG', label: '톤백' },
  { value: 'DRUM', label: '드럼통' },
  { value: 'ROLL', label: '롤' },
  { value: 'CRATE', label: '목재 상자' },
  { value: 'UNPACKED', label: '포장 없음' },
  { value: 'OTHER', label: '기타' },
]
export const packagingLabel = labelOf(PACKAGING_TYPES)

// 포장 이름과 수량 단위는 구분합니다. 포장 없음·기타는 '개'로 표시합니다.
export const packagingCountUnit = (type) => ({
  PALLET: '팔레트', BOX: '박스', BUNDLE: '묶음', SACK: '포대', TON_BAG: '톤백',
  DRUM: '드럼통', ROLL: '롤', CRATE: '목재 상자', UNPACKED: '개', OTHER: '개',
}[type] ?? '개')

// 서로 다른 포장 단위는 합치지 않습니다. DB 값은 변경하지 않고 표시만 집계합니다.
export const packagingQuantitySummary = (items) => {
  const totals = new Map()
  for (const item of items) {
    if (item.quantity == null) continue
    const unit = packagingCountUnit(item.quantityUnit)
    totals.set(unit, (totals.get(unit) ?? 0) + Number(item.quantity))
  }
  return [...totals].map(([unit, quantity]) => `${num(quantity)} ${unit}`).join(' · ')
}

// 온도 (기본값 없음 → 화주가 꼭 고름)
export const CARGO_TEMPERATURES = [
  { value: 'AMBIENT', label: '상온' },
  { value: 'CHILLED', label: '냉장' },
  { value: 'FROZEN', label: '냉동' },
]
export const temperatureLabel = labelOf(CARGO_TEMPERATURES)

// 취급 주의 (boolean 3칸, 응답 칸 이름)
export const HANDLING_FLAGS = [
  { key: 'fragile', label: '파손 주의' },
  { key: 'nonStackable', label: '위로 쌓기 금지' },
  { key: 'keepDry', label: '습기 주의' },
]
export const handlingLabels = (r) => HANDLING_FLAGS.filter((f) => r?.[f.key]).map((f) => f.label)

// 결제 방식 (기본값 없음)
export const PAYMENT_METHODS = [
  { value: 'RECEIPT', label: '인수증 (후불)' },
  { value: 'PREPAID', label: '선불' },
  { value: 'COD', label: '착불' },
]
export const paymentLabel = labelOf(PAYMENT_METHODS)

export const LOAD_TYPES = [
  { value: 'EXCLUSIVE', label: '독차' },
  { value: 'SHARED_ALLOWED', label: '혼적 허용' },
]
export const loadTypeLabel = labelOf(LOAD_TYPES)

// 차량 제공 (null = 무관)
export const VEHICLE_PROVISION_TYPES = [
  { value: 'DRIVER_PROVIDED', label: '기사 차량' },
  { value: 'COMPANY_PROVIDED', label: '회사 차량' },
]
export const vehicleProvisionLabel = (v) => (v == null ? '무관' : labelOf(VEHICLE_PROVISION_TYPES)(v))

export const TRIP_TYPES = [
  { value: 'ONE_WAY', label: '편도' },
  { value: 'ROUND_TRIP', label: '왕복' },
]
export const tripTypeLabel = labelOf(TRIP_TYPES)

export const STOP_TYPES = [
  { value: 'PICKUP', label: '상차' },
  { value: 'DROPOFF', label: '하차' },
  { value: 'BOTH', label: '하차 + 상차' },
]
export const stopTypeLabel = labelOf(STOP_TYPES)

export const NOTIFICATION_TYPES = [
  { value: 'APPLICATION_RECEIVED', label: '지원 도착' },
  { value: 'APPLICATION_SELECTED', label: '선정됨' },
  { value: 'APPLICATION_REJECTED', label: '거절됨' },
  { value: 'ASSIGNMENT_CANCELLED', label: '배차 취소' },
  { value: 'SHIPMENT_STATUS_CHANGED', label: '운송 상태 변경' },
  { value: 'RECURRING_OFFER', label: '정기 운송 우선 제안' },
  { value: 'VERIFICATION_RESULT', label: '인증 결과' },
  { value: 'LICENSE_EXPIRING', label: '면허 만료 임박' },
  { value: 'SETTLEMENT_PAID', label: '정산 지급' },
  { value: 'NOTICE', label: '공지' },
]
export const notificationTypeLabel = labelOf(NOTIFICATION_TYPES)

export const COMPANY_ROLES = [
  { value: 'ADMIN', label: '관리자' },
  { value: 'DISPATCHER', label: '배차 담당' },
  { value: 'REQUESTER', label: '요청 담당' },
  { value: 'DRIVER', label: '기사' },
]
export const companyRoleLabel = labelOf(COMPANY_ROLES)

// 회사 소속 기사 형태 (AffiliationType)
export const AFFILIATION_TYPES = [
  { value: 'DIRECT', label: '직영' },
  { value: 'JIIP', label: '지입' },
]
export const affiliationLabel = labelOf(AFFILIATION_TYPES)

// 상태 표의 dot = 배지 앞 작은 점 색 (배지는 흰 바탕 + 옅은 테두리 + 점, ui.jsx Badge)
// 인증 상태 — 화면용(GET /api/verifications/me, /api/users/me): NOT_SUBMITTED · REJECTED · APPROVED · SUSPENDED
//            차량(vehicles.verificationStatus): NOT_APPROVED · APPROVED · SUSPENDED
export const VERIFY_STATUS = {
  NOT_SUBMITTED: { label: '인증 전', dot: 'bg-amber-500' },
  NOT_APPROVED: { label: '미승인', dot: 'bg-amber-500' },
  REJECTED: { label: '인증 거절', dot: 'bg-rose-500' },
  APPROVED: { label: '인증 완료', dot: 'bg-emerald-500' },
  SUSPENDED: { label: '정지', dot: 'bg-slate-400' },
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
// 연도까지 붙은 날짜 + 시각 "2026.11.09 14:02" (해가 바뀌어도 헷갈리지 않게)
export const fullDateTime = (s) => {
  const t = parseTime(s)
  return t ? `${fullDate(s)} ${t.h}:${t.mi}` : '-'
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
// 일어난 시각: 하루 안이면 "12분 전 지원" · "방금 지원", 그보다 오래면 "11.9 14:02 지원" (word = 지원 · 배차 …)
export const agoText = (at, now, word) => {
  const t = toMs(at)
  if (t == null) return null
  const ms = Math.max(0, now - t)
  if (ms >= 86400000) return `${dateTime(at)} ${word}`
  const e = elapsedText(ms)
  return e === '방금' ? `방금 ${word}` : `${e} 전 ${word}`
}
// 시도 + 시군구: "경기도 이천시" → "경기 이천시", "서울특별시 강남구" → "서울 강남구", "전라남도 순천시" → "전남 순천시"
const SIDO_SHORT = { 충청북도: '충북', 충청남도: '충남', 전라북도: '전북', 전라남도: '전남', 경상북도: '경북', 경상남도: '경남' }
const shortSido = (s) => (s ? SIDO_SHORT[s] ?? s.replace(/(특별자치시|특별자치도|특별시|광역시|도)$/, '') : '')
export const areaShort = (sido, sigungu) => [shortSido(sido), sigungu].filter(Boolean).join(' ') || '-'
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
// "~까지" 시각: "오늘 14:30" · "내일 09:00" · "11월 28일 14:30" (오늘 · 내일은 dayLabel 과 같은 계산)
export const untilText = (s) => {
  const t = parseTime(s)
  if (!t) return null
  const { text } = dayLabel(s)
  return `${text === '오늘' || text === '내일' ? text : `${t.M}월 ${Number(t.d)}일`} ${t.h}:${t.mi}`
}
// 시각만 "14:30"
export const hourMinute = (s) => {
  const t = parseTime(s)
  return t ? `${t.h}:${t.mi}` : '-'
}
// 수락 기한(10번 #16)이 지났는지: "14:30까지"는 14:30 그 분까지 포함 (서버는 초 단위로 확인 → 그 사이 409 는 다시 불러옴)
export const deadlinePassed = (s, now = Date.now()) => {
  const t = toMs(s)
  return t != null && now >= t + 60000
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
// 예상 운행 분 (시내 20km까지 시속 30, 그 뒤 시속 70 · 10분 단위 반올림)
export const driveMinutes = (km) => {
  const k = Number(km)
  if (!k || k <= 0) return null
  return Math.max(10, Math.round(((Math.min(k, 20) / 30 + Math.max(k - 20, 0) / 70) * 60) / 10) * 10)
}
export const driveTime = (km) => {
  const min = driveMinutes(km)
  if (min == null) return null
  const h = Math.floor(min / 60)
  const m = min % 60
  return `약 ${[h && `${h}시간`, m && `${m}분`].filter(Boolean).join(' ')}`
}

// 목록(페이지) 응답 방어: 서버가 data 를 비우거나 content 를 빼고 보내도 화면이 깨지지 않게
export const asPage = (d) => ({ page: 1, totalPages: 0, totalElements: 0, ...(d ?? {}), content: Array.isArray(d?.content) ? d.content : [] })

// 빈 입력은 null 로 (서버가 "값 없음"으로 받도록)
export const orNull = (v) => (v === '' || v == null ? null : v)

