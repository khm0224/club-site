-- PostgreSQL / 로컬 개발 DB용 임시 목록 데이터 (총 26건)
-- 전제: 화물_ver19_seed.sql의 hwaju@test.com 및 이화주물산 계정이 존재해야 함.
-- 실행: 이 파일 전체를 SQL 도구에서 실행한 뒤 기사 계정으로 요청 찾기 → 최신순 확인.
-- 현재 구현: 긴급 2건 + 오래된 12건이 최신 12건보다 먼저 나옴.
-- 별도 끌어올리기 영역 구현 후: 상단 최대 3건, 일반 목록 페이지 유지 여부 비교용.
-- 제목의 [끌올테스트-v1]로 검색 가능. 재실행하면 기존 데이터는 유지하고 추가하지 않음.
-- 테스트 요청으로 지원/배차하기 전 화면 확인용. 운영 DB에서 실행하지 마세요.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM users u
    JOIN company_members m ON m.user_id = u.user_id AND m.status = 'ACTIVE'
    JOIN companies c ON c.company_id = m.company_id
    WHERE u.email = 'hwaju@test.com' AND c.business_number = '4567890121'
  ) THEN
    RAISE EXCEPTION '기존 시드의 hwaju@test.com / 이화주물산 소속이 필요합니다.';
  END IF;
END $$;

INSERT INTO shipments (
  title, request_type, sender_user_id, sender_company_id, created_by_user_id, request_channel,
  pickup_zonecode, pickup_sido, pickup_sigungu, pickup_lat, pickup_lng, pickup_address,
  pickup_contact_name, pickup_contact_phone,
  delivery_zonecode, delivery_sido, delivery_sigungu, delivery_lat, delivery_lng, delivery_address,
  delivery_contact_name, delivery_contact_phone,
  cargo_type, cargo_description, cargo_packaging_type, cargo_quantity, cargo_weight_kg, max_onboard_weight_kg,
  cargo_temperature, is_fragile, is_non_stackable, keep_dry,
  excluded_cargo_confirmed_at, excluded_cargo_notice_version,
  required_vehicle_type, required_tonnage, distance_km, requires_lift,
  pickup_at, delivery_due_at, estimated_fare, payment_method, is_urgent, status, notes, requested_at
)
SELECT
  '[끌올테스트-v1] ' || x.kind || ' ' || lpad(x.n::text, 2, '0'),
  'COMPANY', u.user_id, c.company_id, u.user_id, 'WEB',
  '17711', '경기', '평택시', 36.9921000, 127.1129000, '경기 평택시 포승읍 평택항로 100',
  '테스트상차', '010-0000-0001',
  '04790', '서울', '성동구', 37.5446000, 127.0557000, '서울 성동구 성수이로 50',
  '테스트하차', '010-0000-0002',
  'GENERAL_GOODS', '목록 노출 확인용 가상 화물', 'PALLET', 3, 1000, 1000,
  'AMBIENT', false, false, false,
  x.registered_at, '2026-11-06',
  'CARGO', 5.00, 68.0, false,
  localtimestamp + interval '2 days' + x.n * interval '1 hour', NULL,
  200000 + x.n * 10000, 'RECEIPT', x.kind = '긴급', 'REQUESTED',
  '끌어올리기 화면 확인용 임시 데이터', x.registered_at
FROM users u
JOIN company_members m ON m.user_id = u.user_id AND m.status = 'ACTIVE'
JOIN companies c ON c.company_id = m.company_id AND c.business_number = '4567890121'
CROSS JOIN (
  SELECT '오래된 요청' AS kind, n, localtimestamp - interval '25 hours' - n * interval '1 hour' AS registered_at
  FROM generate_series(1, 12) AS g(n)
  UNION ALL
  SELECT '최신 요청', n, localtimestamp - n * interval '1 minute'
  FROM generate_series(1, 12) AS g(n)
  UNION ALL
  SELECT '긴급', n, localtimestamp - n * interval '1 minute'
  FROM generate_series(1, 2) AS g(n)
) x
WHERE u.email = 'hwaju@test.com'
  AND NOT EXISTS (SELECT 1 FROM shipments WHERE title LIKE '[끌올테스트-v1]%');

COMMIT;

SELECT shipment_id, title, requested_at, pickup_at, is_urgent
FROM shipments WHERE title LIKE '[끌올테스트-v1]%'
ORDER BY is_urgent DESC, requested_at ASC;

-- 날짜를 새로 맞추려면 테스트 데이터를 제거한 뒤 재실행하세요.
-- 제거는 별도 확인 후 수행: 알림/지원/경유지 등 연관 데이터가 있으면 함께 정리해야 합니다.
