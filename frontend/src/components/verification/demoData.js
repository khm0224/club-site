// 시연용 예시 번호 — backend/src/main/resources/mock/registry.json 과 같은 값 (로드맵 10장 시나리오)
// registry.json 을 바꾸면 여기도 같이 바꿔 주세요.
// 사업자번호 · 차량번호는 DB 에서 한 번만 쓸 수 있어서(공용 DB), 이미 쓴 세트는 다른 세트로 가입해 보세요.
const HANBIT = '220-81-62517' // 한빛운수 (운송사)
const DONGHAE = '211-81-00031' // 동해물류 (운송사)

const CHOI = { name: '최직영', phone: '010-1111-1111', licenseNumber: '11-22-222222-02', licenseExpiryDate: '2030-03-01', freightCertificateNumber: '2023-005678' }
const KIM = { name: '김지입', phone: '010-2222-2222', licenseNumber: '11-24-123456-01', licenseExpiryDate: '2029-05-01', freightCertificateNumber: '2024-001234', businessNumber: '123-45-67891' }
const PARK = { name: '박개인', phone: '010-3333-3333', licenseNumber: '11-21-333333-03', licenseExpiryDate: '2031-07-01', freightCertificateNumber: '2022-009012', businessNumber: '345-67-89013' }
const JUNG = { name: '정혼합', phone: '010-5555-5555', licenseNumber: '11-23-555555-06', licenseExpiryDate: '2030-11-01', freightCertificateNumber: '2021-003456', businessNumber: '567-89-01230' }

// 2026-11-12 추가 세트 (차량은 registry.json vehicles 참고)
const KANG = { name: '강직영', phone: '010-3101-0001', licenseNumber: '12-23-310001-11', licenseExpiryDate: '2031-04-30', freightCertificateNumber: '2024-310001' }
const OH = { name: '오직영', phone: '010-3101-0002', licenseNumber: '12-24-310002-12', licenseExpiryDate: '2030-08-31', freightCertificateNumber: '2023-310002' }
const SEO = { name: '서지입', phone: '010-3101-0003', licenseNumber: '13-22-310003-13', licenseExpiryDate: '2029-12-31', freightCertificateNumber: '2022-310003', businessNumber: '311-47-00211' }
const MOON = { name: '문지입', phone: '010-3101-0004', licenseNumber: '13-25-310004-14', licenseExpiryDate: '2032-06-30', freightCertificateNumber: '2025-310004', businessNumber: '220-87-00342' }
const JANG = { name: '장개인', phone: '010-3101-0005', licenseNumber: '14-21-310005-15', licenseExpiryDate: '2030-02-28', freightCertificateNumber: '2021-310005', businessNumber: '305-12-00456' }
const HONG = { name: '홍개인', phone: '010-3101-0006', licenseNumber: '14-23-310006-16', licenseExpiryDate: '2031-10-31', freightCertificateNumber: '2024-310006', businessNumber: '412-56-00568' }
const NAM = { name: '남혼합', phone: '010-3101-0007', licenseNumber: '16-23-310009-19', licenseExpiryDate: '2031-03-31', freightCertificateNumber: '2022-310009', businessNumber: '301-57-01134' }
const IMBAK = { name: '임박만', phone: '010-3101-0008', licenseNumber: '15-20-310007-17', licenseExpiryDate: '2026-12-05', freightCertificateNumber: '2020-310007', businessNumber: '610-44-00913' }
const CANCEL = { name: '취소자', phone: '010-3101-0009', licenseNumber: '15-22-310008-18', licenseExpiryDate: '2030-05-31', freightCertificateNumber: '2023-310008' }

// 기사: 일하는 방식(workType key)별 정상 · 실패 예시
export const DRIVER_EXAMPLES = [
  { key: 'DIRECT-ok', workType: 'DIRECT', title: '직영 정상 · 최직영', ...CHOI, carrierBusinessNumber: HANBIT },
  { key: 'DIRECT-ok-kang', workType: 'DIRECT', title: '직영 정상 · 강직영 (한빛운수)', ...KANG, carrierBusinessNumber: HANBIT },
  { key: 'DIRECT-ok-oh', workType: 'DIRECT', title: '직영 정상 · 오직영 (동해물류)', ...OH, carrierBusinessNumber: DONGHAE },
  { key: 'DIRECT-fail', workType: 'DIRECT', title: '직영 실패 · 정지된 면허', fail: true, ...CHOI, licenseNumber: '11-20-000000-04', licenseExpiryDate: '2028-01-01', carrierBusinessNumber: HANBIT },
  { key: 'DIRECT-fail-cert', workType: 'DIRECT', title: '직영 실패 · 취소된 화물운송 자격 (취소자)', fail: true, ...CANCEL, carrierBusinessNumber: HANBIT },
  { key: 'JIIP-ok', workType: 'JIIP', title: '지입 정상 · 김지입', ...KIM, carrierBusinessNumber: HANBIT },
  { key: 'JIIP-ok-seo', workType: 'JIIP', title: '지입 정상 · 서지입 (한빛운수)', ...SEO, carrierBusinessNumber: HANBIT },
  { key: 'JIIP-ok-moon', workType: 'JIIP', title: '지입 정상 · 문지입 (동해물류)', ...MOON, carrierBusinessNumber: DONGHAE },
  { key: 'JIIP-fail', workType: 'JIIP', title: '지입 실패 · 폐업 사업자', fail: true, ...KIM, businessNumber: '101-86-00006', carrierBusinessNumber: HANBIT },
  { key: 'INDIVIDUAL-ok', workType: 'INDIVIDUAL', title: '개인 정상 · 박개인', ...PARK },
  { key: 'INDIVIDUAL-ok-jang', workType: 'INDIVIDUAL', title: '개인 정상 · 장개인', ...JANG },
  { key: 'INDIVIDUAL-ok-hong', workType: 'INDIVIDUAL', title: '개인 정상 · 홍개인', ...HONG },
  { key: 'INDIVIDUAL-ok-imbak', workType: 'INDIVIDUAL', title: '개인 정상 · 면허 만료 임박 (임박만)', ...IMBAK },
  { key: 'INDIVIDUAL-fail', workType: 'INDIVIDUAL', title: '개인 실패 · 만료된 면허', fail: true, ...PARK, licenseNumber: '11-15-999999-05', licenseExpiryDate: '2025-01-01' },
  { key: 'MIXED-ok', workType: 'MIXED', title: '혼합 정상 · 정혼합', ...JUNG, carrierBusinessNumber: HANBIT },
  { key: 'MIXED-ok-nam', workType: 'MIXED', title: '혼합 정상 · 남혼합 (동해물류)', ...NAM, carrierBusinessNumber: DONGHAE },
  { key: 'MIXED-fail', workType: 'MIXED', title: '혼합 실패 · 김지입이 혼합 선택', fail: true, ...KIM, carrierBusinessNumber: HANBIT },
]

// 회사 화주 (가입할 때 넣은 사업자번호와 짝) / 개인 화주
export const COMPANY_EXAMPLES = [
  { key: 'ok', title: '정상 · 이화주 (이화주물산 456-78-90121)', phone: '010-4444-4444', representativeName: '이화주', openDate: '2020-03-15' },
  { key: 'ok-song', title: '정상 · 송화주 (송화주상사 509-33-00674)', phone: '010-4101-0001', representativeName: '송화주', openDate: '2016-05-10' },
  { key: 'ok-bae', title: '정상 · 배화주 (배화주유통 130-86-00789)', phone: '010-4101-0002', representativeName: '배화주', openDate: '2021-02-01' },
  { key: 'ok-kwon', title: '정상 · 권화주 (권화주식품 214-87-00895)', phone: '010-4101-0003', representativeName: '권화주', openDate: '2019-10-01' },
  { key: 'fail', title: '실패 · 개업일자 틀림 (이화주물산)', fail: true, phone: '010-4444-4444', representativeName: '이화주', openDate: '2020-03-16' },
  { key: 'fail-suspended', title: '실패 · 휴업 사업자 (휴업상회 120-87-01022)', fail: true, phone: '010-4101-0005', representativeName: '휴업자', openDate: '2018-01-01' },
]
export const PERSONAL_EXAMPLES = [
  { key: 'ok', title: '정상 · 박화주', phone: '010-6666-6666' },
  { key: 'ok-noh', title: '정상 · 노개인', phone: '010-4101-0004' },
]
