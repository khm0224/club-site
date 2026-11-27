/*
 * 발표용 시연 값 채우기 (presentation 브랜치)
 * 화면의 [시연 값 채우기] 버튼이 아래 값을 폼에 넣어 줍니다. 등록 · 저장은 발표자가 직접 누릅니다.
 * - 서버로 아무것도 보내지 않습니다. 값만 채웁니다.
 * - 끄려면 frontend/.env.local 에 VITE_DEMO_FILL=false
 * - 주소는 시드 데이터(db/화물_ver19_seed.sql)에 있는 주소를 씁니다.
 */
export const DEMO_FILL_ON = import.meta.env.VITE_DEMO_FILL !== 'false'

const pad = (n) => String(n).padStart(2, '0')
// datetime-local 값 (이 브라우저 시간대): 오늘에서 days 일 뒤 hh:mm
export const localAt = (days, hh, mm = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hh)}:${pad(mm)}`
}

// 운송 요청 등록: "같은 조건으로 다시 요청"과 같은 모양(restoreRequest 가 읽는 값)
export const demoRequestCopy = () => ({
  title: '성수 매장 납품 (냉장)',
  pickupAddress: '경기 평택시 포승읍 평택항로 100', pickupDetailAddress: '냉장 창고 2번 도크',
  pickupSido: '경기', pickupSigungu: '평택시',
  pickupContactName: '김상차', pickupContactPhone: '01012345678',
  deliveryAddress: '서울 성동구 성수이로 50', deliveryDetailAddress: '1층 하역장',
  deliverySido: '서울', deliverySigungu: '성동구',
  deliveryContactName: '이하차', deliveryContactPhone: '01087654321',
  cargoType: 'FOOD_AGRI', cargoTemperature: 'CHILLED',
  requiredVehicleType: 'REFRIGERATED', requiredTonnage: 5,
  paymentMethod: 'RECEIPT',
  notes: '상차 전 냉장 온도(0~5℃) 확인 부탁드립니다.',
  cargoItems: [{ name: '냉장 식품', quantityUnit: 'PALLET', quantity: 12, weightKg: 4200 }],
})

// 복사 경로가 비워 두는 일정 · 동의 (내일 09:00 상차)
export const demoRequestSchedule = () => ({ pickupAt: localAt(1, 9), excludedCargoConfirmed: true })

// 정기 배송: 월 · 수 · 금 08:00, 1대
export const demoRecurring = () => ({ days: ['MON', 'WED', 'FRI'], pickupTime: '08:00', vehicleCount: 1, confirmed: true })

// 신고: 첫 번째 사유 + 설명
export const demoReport = (options) => ({
  reason: options[0]?.value ?? '',
  text: '약속한 상차 시각에서 1시간이 지나도 오지 않았고 전화도 받지 않았습니다.',
})
