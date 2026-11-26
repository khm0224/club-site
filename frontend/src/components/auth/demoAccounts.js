/*
 * 로그인 화면 양옆에 보여 주는 시연용 계정 정보 (개발 서버에서만 보임).
 * - DEMO_ACCOUNTS: 이미 만들어 둔 계정 = db/화물_ver18_seed.sql 의 시드 계정
 * - SIGNUP_CANDIDATES: 아직 계정은 없고, 가입해서 인증할 수 있는 사람 = backend/src/main/resources/mock/registry.json
 *   각 항목의 signup = 카드를 눌렀을 때 회원가입 칸에 채울 값 (면허 · 사업자번호는 registry.json 과 같아야 인증이 통과 → demoAccounts.test.js 가 대조).
 *   이메일은 시연용으로 지어낸 것 (전화번호 뒷자리를 붙여 겹치지 않게)
 *   (인증 번호는 인증 화면 "시연용 예시 채우기" = components/verification/demoData.js)
 * registry.json 이나 시드를 바꾸면 여기도 같이 바꿔 주세요.
 */
export const DEMO_PASSWORD = 'password123'

export const DEMO_ACCOUNTS = [
  {
    group: '기사',
    items: [
      { email: 'choi@test.com', name: '최직영', desc: '직영 · 인증 완료 (한빛운수)' },
      { email: 'kim@test.com', name: '김지입', desc: '지입 · 인증 완료 (한빛운수)' },
      { email: 'new@test.com', name: '신입', desc: '인증 전 (본인인증부터)' },
    ],
  },
  {
    group: '화주',
    items: [
      { email: 'hwaju@test.com', name: '이화주', desc: '회사 화주 · 인증 완료 (이화주물산 관리자)' },
      { email: 'park@test.com', name: '박화주', desc: '개인 화주 · 본인인증 전' },
      { email: 'wrong@test.com', name: '엉뚱이', desc: '이화주물산에서 내보내진 계정 (소속 해제)' },
    ],
  },
  {
    group: '관리자',
    items: [{ email: 'admin@test.com', name: '관리자', desc: '플랫폼 관리자 (정산 관리)' }],
  },
]

// exception 이 있으면 "예외" 표시 + 결과 한 줄
export const SIGNUP_CANDIDATES = [
  {
    group: '기사',
    role: 'DRIVER',
    items: [
      { name: '강직영', phone: '010-3101-0001', signup: { email: 'kang0001@test.com', licenseNumber: '12-23-310001-11', licenseExpiryDate: '2031-04-30', mainLocation: '경기' }, kind: '직영 · 한빛운수', detail: '경기71바1001 윙바디 11t · 경기78바8008 카고 8t' },
      { name: '오직영', phone: '010-3101-0002', signup: { email: 'oh0002@test.com', licenseNumber: '12-24-310002-12', licenseExpiryDate: '2030-08-31', mainLocation: '강원' }, kind: '직영 · 동해물류', detail: '강원72바2002 카고 25t · 강원79바9009 윙바디 5t' },
      { name: '서지입', phone: '010-3101-0003', signup: { email: 'seo0003@test.com', licenseNumber: '13-22-310003-13', licenseExpiryDate: '2029-12-31', mainLocation: '경기' }, kind: '지입 · 한빛운수', detail: '경기73사3003 탑차 3.5t' },
      { name: '문지입', phone: '010-3101-0004', signup: { email: 'moon0004@test.com', licenseNumber: '13-25-310004-14', licenseExpiryDate: '2032-06-30', mainLocation: '강원' }, kind: '지입 · 동해물류', detail: '강원74사4004 냉동 14t' },
      { name: '박개인', phone: '010-3333-3333', signup: { email: 'park3333@test.com', licenseNumber: '11-21-333333-03', licenseExpiryDate: '2031-07-01', mainLocation: '서울' }, kind: '개인', detail: '서울56아7890 냉장 1t' },
      { name: '장개인', phone: '010-3101-0005', signup: { email: 'jang0005@test.com', licenseNumber: '14-21-310005-15', licenseExpiryDate: '2030-02-28', mainLocation: '서울' }, kind: '개인', detail: '서울75아5005 냉장 1.4t' },
      { name: '홍개인', phone: '010-3101-0006', signup: { email: 'hong0006@test.com', licenseNumber: '14-23-310006-16', licenseExpiryDate: '2031-10-31', mainLocation: '충남' }, kind: '개인', detail: '충남76아6006 카고 18t' },
      { name: '윤신규', phone: '010-7777-7777', signup: { email: 'yoon7777@test.com', licenseNumber: '11-25-777777-07', licenseExpiryDate: '2032-01-01' }, kind: '개인', detail: '등록할 수 있는 차량 없음 (인증까지만)' },
      { name: '정혼합', phone: '010-5555-5555', signup: { email: 'jung5555@test.com', licenseNumber: '11-23-555555-06', licenseExpiryDate: '2030-11-01', mainLocation: '인천' }, kind: '혼합 · 한빛운수', detail: '인천78자1234 카고 1t' },
      { name: '남혼합', phone: '010-3101-0007', signup: { email: 'nam0007@test.com', licenseNumber: '16-23-310009-19', licenseExpiryDate: '2031-03-31', mainLocation: '전남' }, kind: '혼합 · 동해물류', detail: '전남80아8080 윙바디 8t' },
      {
        name: '임박만', phone: '010-3101-0008', signup: { email: 'im0008@test.com', licenseNumber: '15-20-310007-17', licenseExpiryDate: '2026-12-05', mainLocation: '경북' }, kind: '개인', detail: '경북77자7007 카고 2.5t',
        exception: '면허 2026-12-05 만료 — 그 전엔 인증 통과, 지나면 실패',
      },
      {
        name: '취소자', phone: '010-3101-0009', signup: { email: 'chwi0009@test.com', licenseNumber: '15-22-310008-18', licenseExpiryDate: '2030-05-31' }, kind: '직영 · 한빛운수', detail: '차량 없음',
        exception: '화물운송 자격 취소 → 기사 인증 실패',
      },
    ],
  },
  {
    group: '화주',
    role: 'COMPANY',
    items: [
      { name: '송화주', phone: '010-4101-0001', signup: { email: 'song4101@test.com', companyName: '송화주상사', businessNumber: '509-33-00674', representativeName: '송화주' }, kind: '회사 화주 · 법인', detail: '송화주상사 509-33-00674' },
      { name: '배화주', phone: '010-4101-0002', signup: { email: 'bae4102@test.com', companyName: '배화주유통', businessNumber: '130-86-00789', representativeName: '배화주' }, kind: '회사 화주 · 개인사업자', detail: '배화주유통 130-86-00789' },
      { name: '권화주', phone: '010-4101-0003', signup: { email: 'kwon4103@test.com', companyName: '권화주식품', businessNumber: '214-87-00895', representativeName: '권화주' }, kind: '회사 화주 · 법인', detail: '권화주식품 214-87-00895' },
      { name: '노개인', phone: '010-4101-0004', signup: { email: 'noh4104@test.com', personal: true }, kind: '개인 화주', detail: '본인인증만 하면 요청 가능' },
      {
        name: '휴업자', phone: '010-4101-0005', signup: { email: 'hyu4105@test.com', companyName: '휴업상회', businessNumber: '120-87-01022', representativeName: '휴업자' }, kind: '회사 화주', detail: '휴업상회 120-87-01022',
        exception: '휴업 사업자 → 회사 인증 실패',
      },
    ],
  },
]

/**
 * 가입 후보 카드를 눌렀을 때 회원가입 화면에 넘길 값. 약관 동의는 채우지 않음(직접 눌러야 함).
 * 반환: { to: 가입 화면 주소, values: 채울 칸 }
 */
export function signupPrefill(role, candidate) {
  const { personal, ...fields } = candidate.signup
  const type = role === 'COMPANY' ? `&type=${personal ? 'personal' : 'company'}` : ''
  return {
    to: `/signup?role=${role}${type}`,
    values: { name: candidate.name, phone: candidate.phone, password: DEMO_PASSWORD, passwordConfirm: DEMO_PASSWORD, ...fields },
  }
}
