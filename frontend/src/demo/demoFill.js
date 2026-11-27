/*
 * 발표용 시연 값 채우기 (presentation 브랜치)
 * 화면의 [시연 값 채우기] 버튼이 아래 값을 폼에 넣어 줍니다. 등록 · 저장은 발표자가 직접 누릅니다.
 * - 서버로 아무것도 보내지 않습니다. 값만 채웁니다.
 * - 끄려면 frontend/.env.local 에 VITE_DEMO_FILL=false
 * - 주소는 카카오 주소 검색으로 실제 좌표가 나오는 주소여야 합니다 (좌표가 없으면 경로 · 견적 · 일정 계산이 시작되지 않음).
 */
export const DEMO_FILL_ON = import.meta.env.VITE_DEMO_FILL !== 'false'

const pad = (n) => String(n).padStart(2, '0')
// datetime-local 값 (이 브라우저 시간대): 오늘에서 days 일 뒤 hh:mm
export const localAt = (days, hh, mm = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hh)}:${pad(mm)}`
}

// 운송 요청 등록: "같은 조건으로 다시 요청"과 같은 모양(restoreRequest 가 읽는 값). 우편번호가 없으면 서버가 "주소 검색으로 주소를 선택"으로 거절
export const demoRequestCopy = () => ({
  title: '성수 매장 납품',
  // 시드의 '평택항로 100'은 카카오 주소 검색에 없는 주소라 좌표 → 도로 경로 → 일정 계산이 멈춤. 실제로 찾히는 근처 주소로
  pickupAddress: '경기 평택시 포승읍 포승공단순환로 49', pickupDetailAddress: '물류 창고 2번 도크',
  pickupZonecode: '17958', pickupSido: '경기', pickupSigungu: '평택시',
  pickupContactName: '김상차', pickupContactPhone: '01012345678',
  deliveryAddress: '서울 성동구 성수이로 50', deliveryDetailAddress: '1층 하역장',
  deliveryZonecode: '04784', deliverySido: '서울', deliverySigungu: '성동구',
  deliveryContactName: '이하차', deliveryContactPhone: '01087654321',
  // 시연 기사 최직영(choi@test.com)의 카고 5톤으로 지원할 수 있게 상온 · 카고 (시드 기사 중 냉장 차량은 없음)
  cargoType: 'FOOD_AGRI', cargoTemperature: 'AMBIENT',
  requiredVehicleType: 'CARGO', requiredTonnage: 5,
  paymentMethod: 'RECEIPT',
  notes: '하차 30분 전에 연락 부탁드립니다.',
  cargoItems: [{ name: '포장 식품', quantityUnit: 'PALLET', quantity: 12, weightKg: 4200 }],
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
