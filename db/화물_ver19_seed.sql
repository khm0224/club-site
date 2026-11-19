-- ver19: 기존 가상 데이터 유지. reports/user_sanctions는 공유 DB처럼 0건.
-- =====================================================================
-- 화물_ver19_seed.sql  (PostgreSQL) - 2차 테스트 계정 · 가상 데이터 (2차_내용 P0-8)
-- 먼저 db/화물_ver19.sql 을 새(빈) DB 에 실행한 뒤 이 파일을 실행합니다. 한 번만 실행 (두 번 넣으면 UNIQUE 위반).
--
-- 계정은 docs/postman테스트.md 와 같은 이메일 · 비밀번호(password123), 1차 Postman 0~8단계를 모두 마친 상태:
--   choi@test.com   최직영  기사 (한빛운수 직영)   인증 · 차량(경기12바3456 카고 5톤) 완료
--   kim@test.com    김지입  기사 (한빛운수 지입 + 김지입운송)  인증 · 차량(경기34사5678 윙바디 5톤) 완료
--   new@test.com    신입    기사 (인증 안 함)
--   hwaju@test.com  이화주  회사 화주 (이화주물산, 사업자 인증 완료, 역할 ADMIN + REQUESTER)
--   wrong@test.com  엉뚱이  회사 화주였다가 이화주 인증 때 내보내짐 (소속 LEFT)
--   park@test.com   박화주  개인 화주 (본인인증 안 함)
--   admin@test.com  관리자  플랫폼 관리자 (is_platform_admin, 서버에서만 부여 → 시드로 넣음)
--
-- 운송 요청 (모두 이화주물산 · 이화주):
--   ① 배차 대기   평택 → 성수   카고 5톤 · 일반 공산품      (기사 목록에 보임, 최직영이 수락 가능)
--   ② 배차 확정   인천 → 이천   카고 5톤 · 건축자재        (최직영, 출발 전)
--   ③ 하차 완료   평택 → 부산   윙바디 5톤 · 가구 (파손 주의) (김지입, 화주 완료 확인 대기 → P4)
--   ④ 취소       성수 → 평택   냉장 2.5톤 · 식품          (화주 취소, 사유 있음)
--   ⑤ 배차 대기   성수 → 인천   냉장 2.5톤 · 식품 (냉장)     (냉장탑차가 없어 아무도 수락 못 함)
--
-- 시각은 실행 시점(localtimestamp) 기준으로 계산 → 언제 넣어도 "상차 ≥ 등록 + 1시간" 등 CHECK 를 지킴.
-- 약관 · 개인정보 · 1-5 확인 문구 버전 = 2026-11-06 (PolicyVersions)
-- =====================================================================

BEGIN;

-- ---------- 회원 (비밀번호 password123 의 BCrypt 해시) ----------
INSERT INTO users (email, password_hash, name, phone, phone_verified_at, is_driver, is_requester, is_platform_admin,
                   status, terms_agreed_at, terms_version, privacy_agreed_at, privacy_version, token_version, created_at)
VALUES
  ('choi@test.com',  '$2a$10$2PYcS6XUVfAukrFgaUxgbuQm/V6VugyJUs.Bf3jiiROz5TonQnhIS', '최직영', '010-1111-1111', localtimestamp - interval '20 days', true,  false, false, 'ACTIVE', localtimestamp - interval '21 days', '2026-11-06', localtimestamp - interval '21 days', '2026-11-06', 0, localtimestamp - interval '21 days'),
  ('kim@test.com',   '$2a$10$2PYcS6XUVfAukrFgaUxgbuQm/V6VugyJUs.Bf3jiiROz5TonQnhIS', '김지입', '010-2222-2222', localtimestamp - interval '20 days', true,  false, false, 'ACTIVE', localtimestamp - interval '21 days', '2026-11-06', localtimestamp - interval '21 days', '2026-11-06', 0, localtimestamp - interval '21 days'),
  ('new@test.com',   '$2a$10$2PYcS6XUVfAukrFgaUxgbuQm/V6VugyJUs.Bf3jiiROz5TonQnhIS', '신입',   NULL,            NULL,                                true,  false, false, 'ACTIVE', localtimestamp - interval '3 days',  '2026-11-06', localtimestamp - interval '3 days',  '2026-11-06', 0, localtimestamp - interval '3 days'),
  ('hwaju@test.com', '$2a$10$2PYcS6XUVfAukrFgaUxgbuQm/V6VugyJUs.Bf3jiiROz5TonQnhIS', '이화주', '010-4444-4444', localtimestamp - interval '19 days', false, true,  false, 'ACTIVE', localtimestamp - interval '20 days', '2026-11-06', localtimestamp - interval '20 days', '2026-11-06', 0, localtimestamp - interval '20 days'),
  ('wrong@test.com', '$2a$10$2PYcS6XUVfAukrFgaUxgbuQm/V6VugyJUs.Bf3jiiROz5TonQnhIS', '엉뚱이', NULL,            NULL,                                false, true,  false, 'ACTIVE', localtimestamp - interval '20 days', '2026-11-06', localtimestamp - interval '20 days', '2026-11-06', 0, localtimestamp - interval '20 days'),
  ('park@test.com',  '$2a$10$2PYcS6XUVfAukrFgaUxgbuQm/V6VugyJUs.Bf3jiiROz5TonQnhIS', '박화주', '010-6666-6666', NULL,                                false, true,  false, 'ACTIVE', localtimestamp - interval '21 days', '2026-11-06', localtimestamp - interval '21 days', '2026-11-06', 0, localtimestamp - interval '21 days'),
  ('admin@test.com', '$2a$10$2PYcS6XUVfAukrFgaUxgbuQm/V6VugyJUs.Bf3jiiROz5TonQnhIS', '관리자', NULL,            NULL,                                false, false, true,  'ACTIVE', localtimestamp - interval '30 days', '2026-11-06', localtimestamp - interval '30 days', '2026-11-06', 0, localtimestamp - interval '30 days');

-- ---------- 회사 (registry.json 의 사업자) ----------
INSERT INTO companies (company_name, business_number, representative_name, business_type, is_shipper, is_carrier,
                       status, open_date, verification_status, verified_at, created_at)
VALUES
  ('한빛운수',   '2208162517', '한대표', 'CORPORATION',     false, true,  'ACTIVE', DATE '2010-04-01', 'APPROVED', localtimestamp - interval '20 days', localtimestamp - interval '20 days'),
  ('김지입운송', '1234567891', '김지입', 'SOLE_PROPRIETOR', false, true,  'ACTIVE', DATE '2021-06-01', 'APPROVED', localtimestamp - interval '20 days', localtimestamp - interval '20 days'),
  ('이화주물산', '4567890121', '이화주', 'CORPORATION',     true,  false, 'ACTIVE', DATE '2020-03-15', 'APPROVED', localtimestamp - interval '19 days', localtimestamp - interval '20 days');

-- ---------- 기사 ----------
INSERT INTO drivers (user_id, main_location, license_number, license_expiry_date, freight_certificate_number,
                     operates_independently, independent_business_company_id, verification_status, verified_at,
                     is_drivable, created_at)
VALUES
  ((SELECT user_id FROM users WHERE email = 'choi@test.com'), '경기 평택', '11-22-222222-02', DATE '2030-03-01', '2023-005678',
   false, NULL, 'APPROVED', localtimestamp - interval '20 days', true, localtimestamp - interval '21 days'),
  ((SELECT user_id FROM users WHERE email = 'kim@test.com'), '경기 화성', '11-24-123456-01', DATE '2029-05-01', '2024-001234',
   true, (SELECT company_id FROM companies WHERE business_number = '1234567891'), 'APPROVED', localtimestamp - interval '20 days', true, localtimestamp - interval '21 days'),
  ((SELECT user_id FROM users WHERE email = 'new@test.com'), NULL, '11-99-999999-99', NULL, NULL,
   false, NULL, 'NOT_APPROVED', NULL, true, localtimestamp - interval '3 days');

-- ---------- 회사 소속 + 역할 ----------
INSERT INTO company_members (user_id, company_id, affiliation_type, status, requested_at, approved_at, joined_at, left_at)
VALUES
  ((SELECT user_id FROM users WHERE email = 'hwaju@test.com'), (SELECT company_id FROM companies WHERE business_number = '4567890121'),
   NULL, 'ACTIVE', localtimestamp - interval '20 days', localtimestamp - interval '20 days', localtimestamp - interval '20 days', NULL),
  ((SELECT user_id FROM users WHERE email = 'wrong@test.com'), (SELECT company_id FROM companies WHERE business_number = '4567890121'),
   NULL, 'LEFT', localtimestamp - interval '20 days', localtimestamp - interval '20 days', localtimestamp - interval '20 days', localtimestamp - interval '19 days'),
  ((SELECT user_id FROM users WHERE email = 'choi@test.com'), (SELECT company_id FROM companies WHERE business_number = '2208162517'),
   'DIRECT', 'ACTIVE', localtimestamp - interval '20 days', localtimestamp - interval '20 days', localtimestamp - interval '20 days', NULL),
  ((SELECT user_id FROM users WHERE email = 'kim@test.com'), (SELECT company_id FROM companies WHERE business_number = '2208162517'),
   'JIIP', 'ACTIVE', localtimestamp - interval '20 days', localtimestamp - interval '20 days', localtimestamp - interval '20 days', NULL);

INSERT INTO company_member_roles (company_member_id, role)
SELECT m.company_member_id, r.role
FROM company_members m
JOIN users u ON u.user_id = m.user_id
JOIN (VALUES ('hwaju@test.com', 'ADMIN'), ('hwaju@test.com', 'REQUESTER'),
             ('wrong@test.com', 'ADMIN'), ('wrong@test.com', 'REQUESTER'),
             ('choi@test.com', 'DRIVER'), ('kim@test.com', 'DRIVER')) AS r(email, role) ON r.email = u.email;

-- ---------- 기사 인증 신청서 (자동 심사 승인) ----------
INSERT INTO driver_applications (driver_id, application_kind, requested_type, requested_affiliation_type,
                                 business_number_input, carrier_business_number_input, main_location,
                                 license_number, license_expiry_date, freight_certificate_number,
                                 independent_business_company_id, company_member_id, status, submitted_at, reviewed_at, created_at)
VALUES
  ((SELECT d.driver_id FROM drivers d JOIN users u ON u.user_id = d.user_id WHERE u.email = 'choi@test.com'),
   'INITIAL', 'COMPANY', 'DIRECT', NULL, '2208162517', '경기 평택', '11-22-222222-02', DATE '2030-03-01', '2023-005678',
   NULL,
   (SELECT m.company_member_id FROM company_members m JOIN users u ON u.user_id = m.user_id WHERE u.email = 'choi@test.com'),
   'APPROVED', localtimestamp - interval '20 days', localtimestamp - interval '20 days', localtimestamp - interval '20 days'),
  ((SELECT d.driver_id FROM drivers d JOIN users u ON u.user_id = d.user_id WHERE u.email = 'kim@test.com'),
   'INITIAL', 'HYBRID', 'JIIP', '1234567891', '2208162517', '경기 화성', '11-24-123456-01', DATE '2029-05-01', '2024-001234',
   (SELECT company_id FROM companies WHERE business_number = '1234567891'),
   (SELECT m.company_member_id FROM company_members m JOIN users u ON u.user_id = m.user_id WHERE u.email = 'kim@test.com'),
   'APPROVED', localtimestamp - interval '20 days', localtimestamp - interval '20 days', localtimestamp - interval '20 days');

-- ---------- 차량 (한빛운수 명의) + 기사 사용 배정 ----------
INSERT INTO vehicles (owner_type, owner_company_id, plate_number, vehicle_type, tonnage, has_lift,
                      verification_status, verified_at, status, created_at)
VALUES
  ('COMPANY', (SELECT company_id FROM companies WHERE business_number = '2208162517'), '경기12바3456', 'CARGO',     5.00, false,
   'APPROVED', localtimestamp - interval '19 days', 'AVAILABLE', localtimestamp - interval '19 days'),
  ('COMPANY', (SELECT company_id FROM companies WHERE business_number = '2208162517'), '경기34사5678', 'WING_BODY', 5.00, false,
   'APPROVED', localtimestamp - interval '19 days', 'AVAILABLE', localtimestamp - interval '19 days');

INSERT INTO vehicle_assignments (vehicle_id, driver_id, company_member_id, assigned_at)
SELECT v.vehicle_id, d.driver_id, m.company_member_id, localtimestamp - interval '19 days'
FROM (VALUES ('경기12바3456', 'choi@test.com'), ('경기34사5678', 'kim@test.com')) AS x(plate, email)
JOIN vehicles v ON v.plate_number = x.plate
JOIN users u ON u.email = x.email
JOIN drivers d ON d.user_id = u.user_id
JOIN company_members m ON m.user_id = u.user_id AND m.status = 'ACTIVE';

-- ---------- 운송 요청 5건 (이화주물산) ----------
-- 운임 = FeeCalculator(P0, 1차 금액): 기본 50,000 + km × 1,500 + 톤 × 20,000 + 차종(윙바디 10,000 / 냉장 · 냉동 30,000)
--        + 화물(냉장 · 냉동 20,000, 아니면 파손 15,000) → 100원 올림
INSERT INTO shipments (
  title, request_type, sender_user_id, sender_company_id, created_by_user_id, request_channel,
  pickup_zonecode, pickup_sido, pickup_sigungu, pickup_lat, pickup_lng, pickup_address, pickup_detail_address,
  pickup_contact_name, pickup_contact_phone, pickup_memo,
  delivery_zonecode, delivery_sido, delivery_sigungu, delivery_lat, delivery_lng, delivery_address, delivery_detail_address,
  delivery_contact_name, delivery_contact_phone, delivery_memo,
  cargo_type, cargo_description, cargo_packaging_type, cargo_quantity, cargo_weight_kg, max_onboard_weight_kg,
  cargo_temperature, is_fragile, is_non_stackable, keep_dry,
  excluded_cargo_confirmed_at, excluded_cargo_notice_version,
  required_vehicle_type, required_tonnage, distance_km, requires_lift,
  pickup_at, delivery_due_at, estimated_fare, payment_method, is_urgent, status, notes, requested_at, updated_at)
SELECT
  x.title, 'COMPANY', u.user_id, c.company_id, u.user_id, 'WEB',
  x.p_zone, x.p_sido, x.p_sigungu, x.p_lat, x.p_lng, x.p_addr, x.p_detail, x.p_name, x.p_phone, x.p_memo,
  x.d_zone, x.d_sido, x.d_sigungu, x.d_lat, x.d_lng, x.d_addr, x.d_detail, x.d_name, x.d_phone, x.d_memo,
  x.cargo_type, x.cargo_desc, x.pack, x.qty, x.weight, x.weight,
  x.temp, x.fragile, false, false,
  x.requested_at, '2026-11-06',
  x.vtype, x.tonnage, x.km, false,
  x.pickup_at, x.due_at, x.fare, x.pay, false, x.status, x.notes, x.requested_at, x.updated_at
FROM users u
JOIN company_members m ON m.user_id = u.user_id AND m.status = 'ACTIVE'
JOIN companies c ON c.company_id = m.company_id
CROSS JOIN (VALUES
  -- ① 배차 대기
  ('[시드①] 평택 → 성수 팔레트', '17711', '경기', '평택시', 36.9921000, 127.1129000, '경기 평택시 포승읍 평택항로 100', '1공장 3번 게이트', '박상차', '010-4000-0001', '출입 시 신분증 지참',
   '04790', '서울', '성동구', 37.5446000, 127.0557000, '서울 성동구 성수이로 50', '성수 물류창고', '최하차', '010-4000-0002', '하차 예약 09~16시',
   'GENERAL_GOODS', '볼트 · 너트', 'PALLET', 10, 3500.00, 'AMBIENT', false,
   'CARGO', 5.00, 68.0, date_trunc('day', localtimestamp) + interval '2 days 9 hours', NULL::timestamp, 252000.00, 'RECEIPT', 'REQUESTED',
   '지게차 상차 가능', localtimestamp, NULL::timestamp),
  -- ② 배차 확정 (최직영)
  ('[시드②] 인천 → 이천 철근', '22382', '인천', '중구', 37.4563000, 126.7052000, '인천 중구 서해대로 200', NULL, '정상차', '010-4000-0003', NULL,
   '17380', '경기', '이천시', 37.2792000, 127.4425000, '경기 이천시 부발읍 경충대로 300', '자재 야적장', '한하차', '010-4000-0004', NULL,
   'CONSTRUCTION', '철근 묶음', 'UNPACKED', 20, 4800.00, 'AMBIENT', false,
   'CARGO', 5.00, 85.5, date_trunc('day', localtimestamp) + interval '1 day 10 hours', NULL::timestamp, 278300.00, 'PREPAID', 'ASSIGNED',
   NULL, localtimestamp - interval '1 day', localtimestamp - interval '22 hours'),
  -- ③ 하차 완료 (김지입, 화주 완료 확인 대기)
  ('[시드③] 평택 → 부산 가구', '17711', '경기', '평택시', 36.9921000, 127.1129000, '경기 평택시 포승읍 평택항로 100', '2공장', '박상차', '010-4000-0001', NULL,
   '48058', '부산', '해운대구', 35.1796000, 129.0756000, '부산 해운대구 센텀중앙로 90', '쇼룸 지하 하역장', '오하차', '010-4000-0005', '엘리베이터 사용 가능',
   'FURNITURE_APPLIANCE', '사무용 책상', 'BOX', 40, 2200.00, 'AMBIENT', true,
   'WING_BODY', 5.00, 330.0, date_trunc('day', localtimestamp) - interval '2 days' + interval '8 hours', NULL::timestamp, 670000.00, 'RECEIPT', 'DELIVERED',
   '파손 주의, 위로 쌓지 말아 주세요', localtimestamp - interval '4 days', localtimestamp - interval '2 days' + interval '6 hours'),
  -- ④ 취소
  ('[시드④] 성수 → 평택 냉장 식품', '04790', '서울', '성동구', 37.5446000, 127.0557000, '서울 성동구 성수이로 50', NULL, '최하차', '010-4000-0002', NULL,
   '17711', '경기', '평택시', 36.9921000, 127.1129000, '경기 평택시 포승읍 평택항로 100', NULL, '박상차', '010-4000-0001', NULL,
   'FOOD_AGRI', '샐러드 채소', 'BOX', 120, 1500.00, 'CHILLED', false,
   'REFRIGERATED', 2.50, 72.0, date_trunc('day', localtimestamp) + interval '1 day 7 hours', NULL::timestamp, 258000.00, 'COD', 'CANCELLED',
   NULL, localtimestamp - interval '2 days', localtimestamp - interval '1 day'),
  -- ⑤ 배차 대기 (냉장탑차 필요 → 시드 기사는 아무도 수락 못 함)
  ('[시드⑤] 성수 → 인천 냉장 식품', '04790', '서울', '성동구', 37.5446000, 127.0557000, '서울 성동구 성수이로 50', NULL, '최하차', '010-4000-0002', NULL,
   '22382', '인천', '중구', 37.4563000, 126.7052000, '인천 중구 서해대로 200', '냉장 창고 2동', '정상차', '010-4000-0003', NULL,
   'FOOD_AGRI', '우유 · 요거트', 'PALLET', 4, 1800.00, 'CHILLED', false,
   'REFRIGERATED', 2.50, 45.0, date_trunc('day', localtimestamp) + interval '3 days 6 hours', date_trunc('day', localtimestamp) + interval '3 days 12 hours', 217500.00, 'RECEIPT', 'REQUESTED',
   NULL, localtimestamp, NULL::timestamp)
) AS x(title, p_zone, p_sido, p_sigungu, p_lat, p_lng, p_addr, p_detail, p_name, p_phone, p_memo,
       d_zone, d_sido, d_sigungu, d_lat, d_lng, d_addr, d_detail, d_name, d_phone, d_memo,
       cargo_type, cargo_desc, pack, qty, weight, temp, fragile,
       vtype, tonnage, km, pickup_at, due_at, fare, pay, status, notes, requested_at, updated_at)
WHERE u.email = 'hwaju@test.com';

-- ---------- 배차 2건 ----------
INSERT INTO shipment_assignments (shipment_id, driver_id, vehicle_id, carrier_company_id, company_member_id, assigned_by_user_id,
                                  status, assigned_at, accepted_at, departed_at, picked_up_at, delivered_at)
SELECT s.shipment_id, d.driver_id, v.vehicle_id, v.owner_company_id, m.company_member_id, u.user_id,
       x.status, s.requested_at + interval '2 hours', s.requested_at + interval '2 hours',
       x.departed_at, x.picked_up_at, x.delivered_at
FROM (VALUES
  ('[시드②] 인천 → 이천 철근', 'choi@test.com', '경기12바3456', 'ACCEPTED', NULL::timestamp, NULL::timestamp, NULL::timestamp),
  ('[시드③] 평택 → 부산 가구', 'kim@test.com',  '경기34사5678', 'DELIVERED',
     date_trunc('day', localtimestamp) - interval '2 days' + interval '7 hours',
     date_trunc('day', localtimestamp) - interval '2 days' + interval '9 hours',
     date_trunc('day', localtimestamp) - interval '2 days' + interval '14 hours')
) AS x(title, email, plate, status, departed_at, picked_up_at, delivered_at)
JOIN shipments s ON s.title = x.title
JOIN users u ON u.email = x.email
JOIN drivers d ON d.user_id = u.user_id
JOIN vehicles v ON v.plate_number = x.plate
JOIN company_members m ON m.user_id = u.user_id AND m.status = 'ACTIVE';

-- ---------- 상태 이력 (B1) ----------
-- 요청: 처음 생성 (5건 모두, 화주)
INSERT INTO shipment_status_histories (target_type, shipment_id, from_status, to_status, changed_by_type, changed_by_user_id, reason, changed_at)
SELECT 'SHIPMENT', s.shipment_id, NULL, 'REQUESTED', 'USER', s.sender_user_id, NULL, s.requested_at
FROM shipments s WHERE s.title LIKE '[시드%';

-- 요청: 이후 변경
INSERT INTO shipment_status_histories (target_type, shipment_id, from_status, to_status, changed_by_type, changed_by_user_id, reason, changed_at)
SELECT 'SHIPMENT', s.shipment_id, x.from_status, x.to_status, 'USER',
       CASE WHEN x.by_shipper THEN s.sender_user_id ELSE a.assigned_by_user_id END, x.reason, x.at
FROM (VALUES
  ('[시드②] 인천 → 이천 철근', 'REQUESTED', 'ASSIGNED',  false, NULL, localtimestamp - interval '22 hours'),
  ('[시드③] 평택 → 부산 가구', 'REQUESTED', 'ASSIGNED',  false, NULL, localtimestamp - interval '4 days' + interval '2 hours'),
  ('[시드③] 평택 → 부산 가구', 'ASSIGNED',  'PICKED_UP', false, NULL, date_trunc('day', localtimestamp) - interval '2 days' + interval '9 hours'),
  ('[시드③] 평택 → 부산 가구', 'PICKED_UP', 'DELIVERED', false, NULL, date_trunc('day', localtimestamp) - interval '2 days' + interval '14 hours'),
  ('[시드④] 성수 → 평택 냉장 식품', 'REQUESTED', 'CANCELLED', true, '거래처 사정으로 출고 일정이 취소됨', localtimestamp - interval '1 day')
) AS x(title, from_status, to_status, by_shipper, reason, at)
JOIN shipments s ON s.title = x.title
LEFT JOIN shipment_assignments a ON a.shipment_id = s.shipment_id;

-- 배차 이력
INSERT INTO shipment_status_histories (target_type, shipment_id, shipment_assignment_id, from_status, to_status, changed_by_type, changed_by_user_id, changed_at)
SELECT 'ASSIGNMENT', a.shipment_id, a.shipment_assignment_id, x.from_status, x.to_status, 'USER', a.assigned_by_user_id, x.at
FROM (VALUES
  ('[시드②] 인천 → 이천 철근', NULL,        'ACCEPTED',  localtimestamp - interval '22 hours'),
  ('[시드③] 평택 → 부산 가구', NULL,        'ACCEPTED',  localtimestamp - interval '4 days' + interval '2 hours'),
  ('[시드③] 평택 → 부산 가구', 'ACCEPTED',  'DEPARTED',  date_trunc('day', localtimestamp) - interval '2 days' + interval '7 hours'),
  ('[시드③] 평택 → 부산 가구', 'DEPARTED',  'PICKED_UP', date_trunc('day', localtimestamp) - interval '2 days' + interval '9 hours'),
  ('[시드③] 평택 → 부산 가구', 'PICKED_UP', 'DELIVERED', date_trunc('day', localtimestamp) - interval '2 days' + interval '14 hours')
) AS x(title, from_status, to_status, at)
JOIN shipments s ON s.title = x.title
JOIN shipment_assignments a ON a.shipment_id = s.shipment_id;

-- ---------- 알림 (P6 알림함 화면 확인용) ----------
INSERT INTO notifications (user_id, type, title, body, shipment_id, read_at, created_at)
SELECT u.user_id, x.type, x.title, x.body, s.shipment_id, x.read_at, x.created_at
FROM (VALUES
  ('hwaju@test.com', 'SHIPMENT_STATUS_CHANGED', '하차가 완료되었습니다', '[시드③] 평택 → 부산 가구 운송의 하차가 끝났습니다. 완료 확인을 눌러 주세요.', '[시드③] 평택 → 부산 가구',
   NULL::timestamp, date_trunc('day', localtimestamp) - interval '2 days' + interval '14 hours'),
  ('hwaju@test.com', 'VERIFICATION_RESULT', '사업자 인증이 완료되었습니다', '이화주물산의 사업자 인증이 승인되었습니다.', NULL,
   localtimestamp - interval '18 days', localtimestamp - interval '19 days'),
  ('choi@test.com', 'VERIFICATION_RESULT', '기사 인증이 완료되었습니다', '이제 운송 요청에 지원할 수 있습니다.', NULL,
   localtimestamp - interval '19 days', localtimestamp - interval '20 days')
) AS x(email, type, title, body, shipment_title, read_at, created_at)
JOIN users u ON u.email = x.email
LEFT JOIN shipments s ON s.title = x.shipment_title;

COMMIT;
