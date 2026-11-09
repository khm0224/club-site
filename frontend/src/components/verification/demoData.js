// 시연용 예시 번호 — backend/src/main/resources/mock/registry.json 과 같은 값 (로드맵 10장 시나리오)
// registry.json 을 바꾸면 여기도 같이 바꿔 주세요.
const HANBIT = '220-81-62517' // 한빛운수 (운송사)

const CHOI = { name: '최직영', phone: '010-1111-1111', licenseNumber: '11-22-222222-02', licenseExpiryDate: '2030-03-01', freightCertificateNumber: '2023-005678' }
const KIM = { name: '김지입', phone: '010-2222-2222', licenseNumber: '11-24-123456-01', licenseExpiryDate: '2029-05-01', freightCertificateNumber: '2024-001234', businessNumber: '123-45-67891' }
const PARK = { name: '박개인', phone: '010-3333-3333', licenseNumber: '11-21-333333-03', licenseExpiryDate: '2031-07-01', freightCertificateNumber: '2022-009012', businessNumber: '345-67-89013' }
const JUNG = { name: '정혼합', phone: '010-5555-5555', licenseNumber: '11-23-555555-06', licenseExpiryDate: '2030-11-01', freightCertificateNumber: '2021-003456', businessNumber: '567-89-01230' }

// 기사: 일하는 방식(workType key)별 정상 · 실패 예시
export const DRIVER_EXAMPLES = [
  { key: 'DIRECT-ok', workType: 'DIRECT', title: '직영 정상 · 최직영', ...CHOI, carrierBusinessNumber: HANBIT },
  { key: 'DIRECT-fail', workType: 'DIRECT', title: '직영 실패 · 정지된 면허', fail: true, ...CHOI, licenseNumber: '11-20-000000-04', licenseExpiryDate: '2028-01-01', carrierBusinessNumber: HANBIT },
  { key: 'JIIP-ok', workType: 'JIIP', title: '지입 정상 · 김지입', ...KIM, carrierBusinessNumber: HANBIT },
  { key: 'JIIP-fail', workType: 'JIIP', title: '지입 실패 · 폐업 사업자', fail: true, ...KIM, businessNumber: '101-86-00006', carrierBusinessNumber: HANBIT },
  { key: 'INDIVIDUAL-ok', workType: 'INDIVIDUAL', title: '개인 정상 · 박개인', ...PARK },
  { key: 'INDIVIDUAL-fail', workType: 'INDIVIDUAL', title: '개인 실패 · 만료된 면허', fail: true, ...PARK, licenseNumber: '11-15-999999-05', licenseExpiryDate: '2025-01-01' },
  { key: 'MIXED-ok', workType: 'MIXED', title: '혼합 정상 · 정혼합', ...JUNG, carrierBusinessNumber: HANBIT },
  { key: 'MIXED-fail', workType: 'MIXED', title: '혼합 실패 · 김지입이 혼합 선택', fail: true, ...KIM, carrierBusinessNumber: HANBIT },
]

// 회사 화주 (이화주물산 456-78-90121) / 개인 화주
export const COMPANY_EXAMPLES = [
  { key: 'ok', title: '정상 · 이화주', phone: '010-4444-4444', representativeName: '이화주', openDate: '2020-03-15' },
  { key: 'fail', title: '실패 · 개업일자 틀림', fail: true, phone: '010-4444-4444', representativeName: '이화주', openDate: '2020-03-16' },
]
export const PERSONAL_EXAMPLES = [
  { key: 'ok', title: '정상 · 박화주', phone: '010-6666-6666' },
]
