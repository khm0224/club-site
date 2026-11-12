/*
 * 로그인 화면 양옆에 보여 주는 시연용 계정 정보 (개발 서버에서만 보임).
 * - DEMO_ACCOUNTS: 이미 만들어 둔 계정 = db/화물_ver18_seed.sql 의 시드 계정
 * - SIGNUP_CANDIDATES: 아직 계정은 없고, 가입해서 인증할 수 있는 사람 = backend/src/main/resources/mock/registry.json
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
      { name: '강직영', phone: '010-3101-0001', kind: '직영 · 한빛운수', detail: '경기71바1001 윙바디 11t · 경기78바8008 카고 8t' },
      { name: '오직영', phone: '010-3101-0002', kind: '직영 · 동해물류', detail: '강원72바2002 카고 25t · 강원79바9009 윙바디 5t' },
      { name: '서지입', phone: '010-3101-0003', kind: '지입 · 한빛운수', detail: '경기73사3003 탑차 3.5t' },
      { name: '문지입', phone: '010-3101-0004', kind: '지입 · 동해물류', detail: '강원74사4004 냉동 14t' },
      { name: '박개인', phone: '010-3333-3333', kind: '개인', detail: '서울56아7890 냉장 1t' },
      { name: '장개인', phone: '010-3101-0005', kind: '개인', detail: '서울75아5005 냉장 1.4t' },
      { name: '홍개인', phone: '010-3101-0006', kind: '개인', detail: '충남76아6006 카고 18t' },
      { name: '윤신규', phone: '010-7777-7777', kind: '개인', detail: '등록할 수 있는 차량 없음 (인증까지만)' },
      { name: '정혼합', phone: '010-5555-5555', kind: '혼합 · 한빛운수', detail: '인천78자1234 카고 1t' },
      { name: '남혼합', phone: '010-3101-0007', kind: '혼합 · 동해물류', detail: '전남80아8080 윙바디 8t' },
      {
        name: '임박만', phone: '010-3101-0008', kind: '개인', detail: '경북77자7007 카고 2.5t',
        exception: '면허 2026-12-05 만료 — 그 전엔 인증 통과, 지나면 실패',
      },
      {
        name: '취소자', phone: '010-3101-0009', kind: '직영 · 한빛운수', detail: '차량 없음',
        exception: '화물운송 자격 취소 → 기사 인증 실패',
      },
    ],
  },
  {
    group: '화주',
    role: 'COMPANY',
    items: [
      { name: '송화주', phone: '010-4101-0001', kind: '회사 화주 · 법인', detail: '송화주상사 509-33-00674' },
      { name: '배화주', phone: '010-4101-0002', kind: '회사 화주 · 개인사업자', detail: '배화주유통 130-86-00789' },
      { name: '권화주', phone: '010-4101-0003', kind: '회사 화주 · 법인', detail: '권화주식품 214-87-00895' },
      { name: '노개인', phone: '010-4101-0004', kind: '개인 화주', detail: '본인인증만 하면 요청 가능' },
      {
        name: '휴업자', phone: '010-4101-0005', kind: '회사 화주', detail: '휴업상회 120-87-01022',
        exception: '휴업 사업자 → 회사 인증 실패',
      },
    ],
  },
]
