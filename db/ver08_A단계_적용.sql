-- =====================================================================
-- ver08 A 단계 적용 SQL (로드맵 4-3)  — JPA 가 못 하는 것만
--
-- 실행 순서: 엔티티 수정 → 서버 켜기(새 칸 · 새 테이블 생성) → 서버 끄기 → 이 파일 전체 실행 → 서버 다시 켜기
-- 여러 번 실행해도 안전합니다 (IF EXISTS / IF NOT EXISTS / 지우고 다시 만들기).
-- DB 마다 한 번씩 실행: ver2 DB, 나중에 공용 DB 에 합칠 때 한 번 더.
-- =====================================================================

-- (1) 엔티티에서 뺀 칸 삭제. ddl-auto=update 는 칸을 지우지 않아서,
--     NOT NULL 인 driver_type 이 남아 있으면 기사 가입 INSERT 가 실패함 (칸의 자동 CHECK 도 같이 지워짐)
ALTER TABLE drivers DROP COLUMN IF EXISTS driver_type;

-- (0) + (2) company_members 의 Hibernate 자동 CHECK · 전체 UNIQUE 를 모두 지우고 ver08 규칙으로 다시 만듦
--     - 자동 CHECK 는 테이블을 만들 때의 enum 값만 허용 → PENDING · REJECTED · DRIVER 저장이 실패함
--     - 전체 UNIQUE(user_id, company_id) 는 퇴사 후 재입사를 막음 → 부분 UNIQUE 로 교체
--     이름이 Hibernate 마다 달라서, 이 테이블의 CHECK · UNIQUE 를 이름과 상관없이 전부 지움 (PK 는 안 건드림)
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'company_members'::regclass AND contype IN ('c', 'u') LOOP
    EXECUTE format('ALTER TABLE company_members DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE company_members ADD CONSTRAINT chk_company_member_status
  CHECK (status IN ('PENDING', 'ACTIVE', 'REJECTED', 'LEFT'));
ALTER TABLE company_members ADD CONSTRAINT chk_company_member_member_role
  CHECK (member_role IN ('OWNER', 'MANAGER', 'DRIVER'));
ALTER TABLE company_members ADD CONSTRAINT chk_company_affiliation
  CHECK (affiliation_type IS NULL OR affiliation_type IN ('DIRECT', 'JIIP'));
ALTER TABLE company_members ADD CONSTRAINT chk_company_member_period
  CHECK (left_at IS NULL OR joined_at IS NULL OR left_at >= joined_at);

-- (2)~(5) 부분 UNIQUE
CREATE UNIQUE INDEX IF NOT EXISTS ux_company_member_active
  ON company_members (user_id, company_id) WHERE status IN ('PENDING', 'ACTIVE');
CREATE UNIQUE INDEX IF NOT EXISTS ux_driver_one_pending_application
  ON driver_applications (driver_id) WHERE status = 'PENDING';
CREATE UNIQUE INDEX IF NOT EXISTS ux_driver_one_approved_initial
  ON driver_applications (driver_id) WHERE status = 'APPROVED' AND application_kind = 'INITIAL';
CREATE UNIQUE INDEX IF NOT EXISTS ux_vehicle_one_active_assignment
  ON vehicle_assignments (vehicle_id) WHERE ended_at IS NULL;
-- 실패하면 중복 배차부터 확인: SELECT shipment_id, COUNT(*) FROM dispatches WHERE status <> 'CANCELED' GROUP BY 1 HAVING COUNT(*) > 1;
CREATE UNIQUE INDEX IF NOT EXISTS ux_dispatch_one_active_per_shipment
  ON dispatches (shipment_id) WHERE status <> 'CANCELED';

-- (6) CHECK (지우고 다시 만들어서 여러 번 실행해도 안전)
ALTER TABLE drivers DROP CONSTRAINT IF EXISTS chk_driver_business;
ALTER TABLE drivers ADD CONSTRAINT chk_driver_business CHECK (
  (operates_independently = false AND independent_business_company_id IS NULL) OR
  (operates_independently = true  AND independent_business_company_id IS NOT NULL));

ALTER TABLE companies DROP CONSTRAINT IF EXISTS chk_company_verification_reason;
ALTER TABLE companies ADD CONSTRAINT chk_company_verification_reason CHECK (
  verification_status <> 'APPROVED' OR verification_rejection_reason IS NULL);

ALTER TABLE driver_applications DROP CONSTRAINT IF EXISTS chk_driver_application_type;
ALTER TABLE driver_applications ADD CONSTRAINT chk_driver_application_type CHECK (
  status NOT IN ('PENDING', 'APPROVED') OR
  (requested_type = 'INDIVIDUAL' AND independent_business_company_id IS NOT NULL AND company_member_id IS NULL) OR
  (requested_type = 'COMPANY'    AND independent_business_company_id IS NULL     AND company_member_id IS NOT NULL) OR
  (requested_type = 'HYBRID'     AND independent_business_company_id IS NOT NULL AND company_member_id IS NOT NULL));

ALTER TABLE driver_applications DROP CONSTRAINT IF EXISTS chk_driver_application_affiliation;
ALTER TABLE driver_applications ADD CONSTRAINT chk_driver_application_affiliation CHECK (
  (requested_type = 'INDIVIDUAL' AND requested_affiliation_type IS NULL) OR
  (requested_type IN ('COMPANY', 'HYBRID') AND
    (requested_affiliation_type IN ('DIRECT', 'JIIP') OR
     (status IN ('DRAFT', 'WITHDRAWN') AND requested_affiliation_type IS NULL))));

ALTER TABLE driver_applications DROP CONSTRAINT IF EXISTS chk_driver_application_jiip;
ALTER TABLE driver_applications ADD CONSTRAINT chk_driver_application_jiip CHECK (
  NOT (requested_type = 'COMPANY' AND requested_affiliation_type = 'JIIP'));

ALTER TABLE driver_applications DROP CONSTRAINT IF EXISTS chk_driver_application_license;
ALTER TABLE driver_applications ADD CONSTRAINT chk_driver_application_license CHECK (
  status NOT IN ('PENDING', 'APPROVED') OR license_number IS NOT NULL);

ALTER TABLE driver_applications DROP CONSTRAINT IF EXISTS chk_driver_application_submission;
ALTER TABLE driver_applications ADD CONSTRAINT chk_driver_application_submission CHECK (
  status IN ('DRAFT', 'WITHDRAWN') OR submitted_at IS NOT NULL);

-- vehicles: 명의 칸 · 톤수만 (차종 · 운행 상태 CHECK 는 B 에서. 로드맵 4-3 "실행하면 안 되는 CHECK")
-- 실패하면 확인: SELECT vehicle_id, owner_type, owner_user_id, owner_company_id FROM vehicles;
ALTER TABLE vehicles DROP CONSTRAINT IF EXISTS chk_vehicle_owner;
ALTER TABLE vehicles ADD CONSTRAINT chk_vehicle_owner CHECK (
  (owner_type = 'USER'    AND owner_user_id IS NOT NULL    AND owner_company_id IS NULL) OR
  (owner_type = 'COMPANY' AND owner_company_id IS NOT NULL AND owner_user_id IS NULL));

ALTER TABLE vehicles DROP CONSTRAINT IF EXISTS chk_vehicle_tonnage;
ALTER TABLE vehicles ADD CONSTRAINT chk_vehicle_tonnage CHECK (tonnage > 0);

ALTER TABLE vehicle_assignments DROP CONSTRAINT IF EXISTS chk_vehicle_assignment_period;
ALTER TABLE vehicle_assignments ADD CONSTRAINT chk_vehicle_assignment_period CHECK (
  ended_at IS NULL OR ended_at >= assigned_at);

-- 확인 (결과 보기용)
SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
 WHERE conrelid = 'company_members'::regclass AND contype IN ('c', 'u') ORDER BY 1;
SELECT indexname FROM pg_indexes WHERE indexname LIKE 'ux_%' ORDER BY 1;
