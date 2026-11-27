-- =====================================================================
-- 화물_ver18.sql  (PostgreSQL)
-- 원본: db/화물_ver18.dbml (2026-11-19 현재 구조 동기화)
-- 만든 방법: 기존 @dbml/core 10.3.1 생성본에 2026-11-19 최신 구조 동기화
--           DBML 재생성 시 identity를 GENERATED ALWAYS로 맞추고 아래 부분 인덱스를 포함합니다.
--           + 기존 부분 UNIQUE 14개와 제재 부분 UNIQUE 1개 (DBML이 WHERE 인덱스를 표현 못 함)
-- 내용: 테이블 29 · CHECK 153 · 외래키 87 · 부분 UNIQUE 15 · lower(email) UNIQUE 1
--
-- ※ DBML과 함께 관리합니다. 최신본 동기화 범위와 참고용 덤프의 한계는 db/README.md 참조.
-- ※ 왕복 패치가 통합되어 있습니다. 왕복_테스트_마이그레이션.sql을 추가 실행하지 않습니다.
-- ※ 최신 신고·제재 구조 포함. ver18_to_ver19.sql을 추가 실행하지 않습니다.
-- ※ 새(빈) DB에 한 번만 실행합니다. 1차용 기존 DB에는 실행하지 않습니다.
-- 실행 예: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/화물_ver18.sql
--          이어서 테스트 데이터: psql ... -f db/화물_ver18_seed.sql
-- =====================================================================

CREATE TABLE "users" (
  "user_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "email" varchar(255) NOT NULL,
  "password_hash" varchar(255) NOT NULL,
  "name" varchar(100) NOT NULL,
  "phone" varchar(20),
  "phone_verified_at" timestamp,
  "is_driver" boolean NOT NULL DEFAULT false,
  "is_requester" boolean NOT NULL DEFAULT false,
  "is_platform_admin" boolean NOT NULL DEFAULT false,
  "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
  "withdrawn_at" timestamp,
  "terms_agreed_at" timestamp NOT NULL,
  "terms_version" varchar(20) NOT NULL,
  "privacy_agreed_at" timestamp NOT NULL,
  "privacy_version" varchar(20) NOT NULL,
  "token_version" int NOT NULL DEFAULT 0,
  "created_at" timestamp NOT NULL,
  "updated_at" timestamp,
  CONSTRAINT "chk_users_status" CHECK (status IN ('ACTIVE', 'SUSPENDED', 'WITHDRAWN')),
  CONSTRAINT "chk_users_phone_verified" CHECK (phone_verified_at IS NULL OR phone IS NOT NULL),
  CONSTRAINT "chk_users_agreement_version" CHECK (length(trim(terms_version)) > 0 AND length(trim(privacy_version)) > 0),
  CONSTRAINT "chk_users_token_version" CHECK (token_version >= 0),
  CONSTRAINT "chk_users_withdrawn_at" CHECK ((status = 'WITHDRAWN') = (withdrawn_at IS NOT NULL)),
  CONSTRAINT "chk_users_withdrawn_anonymized" CHECK (status <> 'WITHDRAWN' OR (email = 'withdrawn-' || user_id || '@deleted.invalid' AND name = '탈퇴한 회원' AND phone IS NULL AND phone_verified_at IS NULL))
);

CREATE TABLE "drivers" (
  "driver_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "user_id" bigint UNIQUE NOT NULL,
  "main_location" varchar(100),
  "license_number" varchar(50),
  "license_expiry_date" date,
  "freight_certificate_number" varchar(50),
  "operates_independently" boolean NOT NULL DEFAULT false,
  "independent_business_company_id" bigint,
  "verification_status" varchar(20) NOT NULL DEFAULT 'NOT_APPROVED',
  "verified_at" timestamp,
  "verified_by_user_id" bigint,
  "is_drivable" boolean NOT NULL DEFAULT false,
  "preferred_start_time" time,
  "preferred_end_time" time,
  "profile_image_path" varchar(255),
  "created_at" timestamp NOT NULL,
  "updated_at" timestamp,
  CONSTRAINT "chk_drivers_verification_status" CHECK (verification_status IN ('NOT_APPROVED', 'APPROVED', 'SUSPENDED')),
  CONSTRAINT "chk_driver_approved_license" CHECK (verification_status <> 'APPROVED' OR (license_number IS NOT NULL AND license_expiry_date IS NOT NULL AND freight_certificate_number IS NOT NULL AND verified_at IS NOT NULL)),
  CONSTRAINT "chk_driver_business" CHECK (((operates_independently = false AND independent_business_company_id IS NULL) OR (operates_independently = true AND independent_business_company_id IS NOT NULL)))
);

CREATE TABLE "companies" (
  "company_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "company_name" varchar(150) NOT NULL,
  "business_number" varchar(20) UNIQUE NOT NULL,
  "representative_name" varchar(100),
  "phone" varchar(20),
  "address" varchar(255),
  "business_type" varchar(20) NOT NULL,
  "is_shipper" boolean NOT NULL DEFAULT false,
  "is_carrier" boolean NOT NULL DEFAULT false,
  "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
  "open_date" date,
  "verification_status" varchar(20) NOT NULL DEFAULT 'NOT_APPROVED',
  "verified_at" timestamp,
  "verified_by_user_id" bigint,
  "verification_rejection_reason" text,
  "created_at" timestamp NOT NULL,
  "updated_at" timestamp,
  CONSTRAINT "chk_company_verification_status" CHECK (verification_status IN ('NOT_APPROVED', 'APPROVED', 'SUSPENDED')),
  CONSTRAINT "chk_company_verification_reason" CHECK (verification_status <> 'APPROVED' OR verification_rejection_reason IS NULL),
  CONSTRAINT "chk_companies_business_type" CHECK (business_type IN ('SOLE_PROPRIETOR', 'CORPORATION')),
  CONSTRAINT "chk_companies_status" CHECK (status IN ('ACTIVE', 'SUSPENDED', 'CLOSED'))
);

CREATE TABLE "company_members" (
  "company_member_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "user_id" bigint NOT NULL,
  "company_id" bigint NOT NULL,
  "affiliation_type" varchar(20),
  "status" varchar(20) NOT NULL DEFAULT 'PENDING',
  "requested_at" timestamp NOT NULL,
  "approved_by_user_id" bigint,
  "approved_at" timestamp,
  "rejection_reason" text,
  "joined_at" timestamp,
  "left_at" timestamp,
  CONSTRAINT "chk_company_members_status" CHECK (status IN ('PENDING', 'ACTIVE', 'REJECTED', 'LEFT')),
  CONSTRAINT "chk_company_affiliation" CHECK (affiliation_type IS NULL OR affiliation_type IN ('DIRECT', 'JIIP')),
  CONSTRAINT "chk_company_member_period" CHECK (left_at IS NULL OR joined_at IS NULL OR left_at >= joined_at),
  CONSTRAINT "chk_company_member_left_at" CHECK ((status = 'LEFT') = (left_at IS NOT NULL)),
  CONSTRAINT "chk_company_member_active" CHECK (status <> 'ACTIVE' OR (approved_at IS NOT NULL AND joined_at IS NOT NULL)),
  CONSTRAINT "chk_company_member_rejected" CHECK (status <> 'REJECTED' OR length(trim(coalesce(rejection_reason, ''))) > 0)
);

CREATE TABLE "company_member_roles" (
  "company_member_id" bigint NOT NULL,
  "role" varchar(20) NOT NULL,
  CONSTRAINT "chk_company_member_roles_role" CHECK (role IN ('ADMIN', 'DISPATCHER', 'REQUESTER', 'DRIVER')),
  PRIMARY KEY ("company_member_id", "role")
);

CREATE TABLE "driver_applications" (
  "application_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "driver_id" bigint NOT NULL,
  "application_kind" varchar(20) NOT NULL,
  "requested_type" varchar(20) NOT NULL,
  "requested_affiliation_type" varchar(20),
  "business_number_input" varchar(20),
  "carrier_business_number_input" varchar(20),
  "main_location" varchar(100),
  "license_number" varchar(50),
  "license_expiry_date" date,
  "freight_certificate_number" varchar(50),
  "independent_business_company_id" bigint,
  "company_member_id" bigint,
  "vehicle_id" bigint,
  "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
  "submitted_at" timestamp,
  "reviewed_by_user_id" bigint,
  "reviewed_at" timestamp,
  "rejection_reason" text,
  "applicant_note" text,
  "created_at" timestamp NOT NULL,
  "updated_at" timestamp,
  CONSTRAINT "chk_driver_application_affiliation" CHECK ((requested_type = 'INDIVIDUAL' AND requested_affiliation_type IS NULL) OR (requested_type IN ('COMPANY', 'HYBRID') AND ((requested_affiliation_type IS NOT NULL AND requested_affiliation_type IN ('DIRECT', 'JIIP')) OR (status IN ('DRAFT', 'WITHDRAWN') AND requested_affiliation_type IS NULL)))),
  CONSTRAINT "chk_driver_application_jiip" CHECK (NOT (requested_type = 'COMPANY' AND requested_affiliation_type = 'JIIP')),
  CONSTRAINT "chk_driver_application_license" CHECK (status NOT IN ('PENDING', 'APPROVED') OR (license_number IS NOT NULL AND license_expiry_date IS NOT NULL)),
  CONSTRAINT "chk_driver_applications_application_kind" CHECK (application_kind IN ('INITIAL', 'CHANGE', 'RENEWAL')),
  CONSTRAINT "chk_driver_applications_requested_type" CHECK (requested_type IN ('INDIVIDUAL', 'COMPANY', 'HYBRID')),
  CONSTRAINT "chk_driver_applications_status" CHECK (status IN ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN')),
  CONSTRAINT "chk_driver_application_type" CHECK (status NOT IN ('PENDING', 'APPROVED') OR ((requested_type = 'INDIVIDUAL' AND independent_business_company_id IS NOT NULL AND company_member_id IS NULL) OR (requested_type = 'COMPANY' AND independent_business_company_id IS NULL AND company_member_id IS NOT NULL) OR (requested_type = 'HYBRID' AND independent_business_company_id IS NOT NULL AND company_member_id IS NOT NULL))),
  CONSTRAINT "chk_driver_application_submission" CHECK (status IN ('DRAFT', 'WITHDRAWN') OR submitted_at IS NOT NULL)
);

CREATE TABLE "vehicles" (
  "vehicle_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "owner_type" varchar(20) NOT NULL,
  "owner_user_id" bigint,
  "owner_company_id" bigint,
  "plate_number" varchar(20) UNIQUE NOT NULL,
  "vehicle_type" varchar(30) NOT NULL,
  "tonnage" decimal(5,2) NOT NULL,
  "cargo_length_cm" decimal(8,2),
  "cargo_width_cm" decimal(8,2),
  "cargo_height_cm" decimal(8,2),
  "has_lift" boolean NOT NULL DEFAULT false,
  "verification_status" varchar(20) NOT NULL DEFAULT 'NOT_APPROVED',
  "verified_at" timestamp,
  "verified_by_user_id" bigint,
  "status" varchar(20) NOT NULL DEFAULT 'AVAILABLE',
  "created_at" timestamp NOT NULL,
  "updated_at" timestamp,
  CONSTRAINT "chk_vehicles_owner_type" CHECK (owner_type IN ('USER', 'COMPANY')),
  CONSTRAINT "chk_vehicles_vehicle_type" CHECK (vehicle_type IN ('CARGO', 'BOX', 'WING_BODY', 'REFRIGERATED', 'FREEZER', 'REFRIGERATED_WING_BODY', 'FREEZER_WING_BODY', 'DUAL_TEMP_BOX', 'DUAL_TEMP_WING_BODY')),
  CONSTRAINT "chk_vehicles_status" CHECK (status IN ('AVAILABLE', 'MAINTENANCE', 'INACTIVE')),
  CONSTRAINT "chk_vehicle_owner" CHECK (((owner_type = 'USER' AND owner_user_id IS NOT NULL AND owner_company_id IS NULL) OR (owner_type = 'COMPANY' AND owner_company_id IS NOT NULL AND owner_user_id IS NULL))),
  CONSTRAINT "chk_vehicle_tonnage" CHECK (tonnage > 0),
  CONSTRAINT "chk_vehicle_verification_status" CHECK (verification_status IN ('NOT_APPROVED', 'APPROVED', 'SUSPENDED'))
);

CREATE TABLE "vehicle_assignments" (
  "assignment_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "vehicle_id" bigint NOT NULL,
  "driver_id" bigint NOT NULL,
  "company_member_id" bigint,
  "assigned_at" timestamp NOT NULL,
  "ended_at" timestamp,
  CONSTRAINT "chk_vehicle_assignment_period" CHECK (ended_at IS NULL OR ended_at >= assigned_at)
);

CREATE TABLE "vehicle_inspections" (
  "inspection_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "vehicle_id" bigint NOT NULL,
  "inspection_type" varchar(30) NOT NULL,
  "inspection_date" date NOT NULL,
  "expiry_date" date,
  "result" varchar(20) NOT NULL,
  "notes" text,
  "created_at" timestamp NOT NULL,
  CONSTRAINT "chk_vehicle_inspections_result" CHECK (result IN ('PASS', 'FAIL', 'PENDING'))
);

CREATE TABLE "verification_documents" (
  "document_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "target_type" varchar(20) NOT NULL,
  "driver_id" bigint,
  "vehicle_id" bigint,
  "company_id" bigint,
  "application_id" bigint,
  "document_type" varchar(40) NOT NULL,
  "storage_key" varchar(500) NOT NULL,
  "original_filename" varchar(255) NOT NULL,
  "mime_type" varchar(100),
  "file_size_bytes" bigint,
  "issued_at" date,
  "expires_at" date,
  "status" varchar(20) NOT NULL DEFAULT 'PENDING',
  "uploaded_by_user_id" bigint NOT NULL,
  "uploaded_at" timestamp NOT NULL,
  "reviewed_by_user_id" bigint,
  "reviewed_at" timestamp,
  "rejection_reason" text,
  CONSTRAINT "chk_verification_documents_target_type" CHECK (target_type IN ('DRIVER', 'VEHICLE', 'COMPANY')),
  CONSTRAINT "chk_verification_documents_document_type" CHECK (document_type IN ('DRIVER_LICENSE', 'FREIGHT_CERTIFICATE', 'BUSINESS_REGISTRATION', 'TRANSPORT_LICENSE', 'VEHICLE_REGISTRATION', 'INSURANCE', 'INSPECTION', 'OTHER')),
  CONSTRAINT "chk_verification_documents_status" CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  CONSTRAINT "chk_document_target" CHECK (((target_type = 'DRIVER' AND driver_id IS NOT NULL AND vehicle_id IS NULL AND company_id IS NULL) OR (target_type = 'VEHICLE' AND driver_id IS NULL AND vehicle_id IS NOT NULL AND company_id IS NULL) OR (target_type = 'COMPANY' AND driver_id IS NULL AND vehicle_id IS NULL AND company_id IS NOT NULL))),
  CONSTRAINT "chk_document_size" CHECK (file_size_bytes IS NULL OR file_size_bytes > 0),
  CONSTRAINT "chk_document_period" CHECK (expires_at IS NULL OR issued_at IS NULL OR expires_at >= issued_at)
);

CREATE TABLE "saved_locations" (
  "location_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "owner_type" varchar(20) NOT NULL,
  "owner_company_id" bigint,
  "owner_user_id" bigint,
  "name" varchar(150) NOT NULL,
  "address" varchar(255) NOT NULL,
  "detail_address" varchar(255),
  "zonecode" varchar(10) NOT NULL,
  "sido" varchar(30) NOT NULL,
  "sigungu" varchar(50) NOT NULL,
  "lat" decimal(10,7) NOT NULL,
  "lng" decimal(10,7) NOT NULL,
  "contact_name" varchar(100),
  "contact_phone" varchar(20),
  "has_forklift" boolean NOT NULL DEFAULT false,
  "max_vehicle_tonnage" decimal(5,2),
  "notes" text,
  "is_favorite" boolean NOT NULL DEFAULT false,
  "created_at" timestamp NOT NULL,
  "updated_at" timestamp,
  CONSTRAINT "chk_saved_location_owner" CHECK ((owner_type = 'USER' AND owner_user_id IS NOT NULL AND owner_company_id IS NULL) OR (owner_type = 'COMPANY' AND owner_company_id IS NOT NULL AND owner_user_id IS NULL)),
  CONSTRAINT "chk_saved_location_lat" CHECK (lat BETWEEN -90 AND 90),
  CONSTRAINT "chk_saved_location_lng" CHECK (lng BETWEEN -180 AND 180),
  CONSTRAINT "chk_saved_location_tonnage" CHECK (max_vehicle_tonnage IS NULL OR max_vehicle_tonnage > 0)
);

CREATE TABLE "shipments" (
  "shipment_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "title" varchar(255),
  "load_type" varchar(20) NOT NULL DEFAULT 'EXCLUSIVE',
  "vehicle_provision_type" varchar(20),
  "group_id" uuid,
  "trip_type" varchar(20) NOT NULL DEFAULT 'ONE_WAY',
  "recurring_id" bigint,
  "recurring_run_id" bigint,
  "recurring_slot_no" int,
  "request_type" varchar(20) NOT NULL,
  "sender_user_id" bigint NOT NULL,
  "sender_company_id" bigint,
  "created_by_user_id" bigint NOT NULL,
  "request_channel" varchar(20) NOT NULL,
  "pickup_location_id" bigint,
  "pickup_zonecode" varchar(10) NOT NULL,
  "pickup_sido" varchar(30) NOT NULL,
  "pickup_sigungu" varchar(50) NOT NULL,
  "pickup_lat" decimal(10,7) NOT NULL,
  "pickup_lng" decimal(10,7) NOT NULL,
  "pickup_address" varchar(255) NOT NULL,
  "pickup_detail_address" varchar(255),
  "pickup_contact_name" varchar(100) NOT NULL,
  "pickup_contact_phone" varchar(20) NOT NULL,
  "pickup_memo" text,
  "delivery_location_id" bigint,
  "delivery_zonecode" varchar(10) NOT NULL,
  "delivery_sido" varchar(30) NOT NULL,
  "delivery_sigungu" varchar(50) NOT NULL,
  "delivery_lat" decimal(10,7) NOT NULL,
  "delivery_lng" decimal(10,7) NOT NULL,
  "delivery_address" varchar(255) NOT NULL,
  "delivery_detail_address" varchar(255),
  "delivery_contact_name" varchar(100) NOT NULL,
  "delivery_contact_phone" varchar(20) NOT NULL,
  "delivery_memo" text,
  "cargo_type" varchar(30) NOT NULL,
  "cargo_description" text,
  "cargo_packaging_type" varchar(20) NOT NULL,
  "cargo_quantity" int NOT NULL,
  "cargo_weight_kg" decimal(10,2) NOT NULL,
  "max_onboard_weight_kg" decimal(10,2) NOT NULL,
  "cargo_volume_m3" decimal(10,3),
  "cargo_temperature" varchar(20) NOT NULL,
  "is_fragile" boolean NOT NULL DEFAULT false,
  "is_non_stackable" boolean NOT NULL DEFAULT false,
  "keep_dry" boolean NOT NULL DEFAULT false,
  "excluded_cargo_confirmed_at" timestamp NOT NULL,
  "excluded_cargo_notice_version" varchar(20) NOT NULL,
  "required_vehicle_type" varchar(30),
  "required_tonnage" decimal(5,2) NOT NULL,
  "required_vehicle_count" int NOT NULL DEFAULT 1,
  "distance_km" decimal(8,1) NOT NULL,
  "requires_lift" boolean NOT NULL DEFAULT false,
  "requires_driver_loading" boolean NOT NULL DEFAULT false,
  "pickup_at" timestamp NOT NULL,
  "delivery_at" timestamp,
  "delivery_due_at" timestamp,
  "return_at" timestamp,
  "estimated_fare" decimal(12,2),
  "agreed_fare" decimal(12,2),
  "vat_included" boolean NOT NULL DEFAULT false,
  "payment_method" varchar(20) NOT NULL,
  "payment_status" varchar(20),
  "paid_at" timestamp,
  "payment_token" varchar(40),
  "is_urgent" boolean NOT NULL DEFAULT false,
  "status" varchar(30) NOT NULL DEFAULT 'REQUESTED',
  "notes" text,
  "requested_at" timestamp NOT NULL,
  "updated_at" timestamp,
  CONSTRAINT "chk_shipment_title" CHECK (title IS NULL OR length(trim(title)) > 0),
  CONSTRAINT "chk_shipment_load_type" CHECK (load_type IN ('EXCLUSIVE', 'SHARED_ALLOWED')),
  CONSTRAINT "chk_shipment_vehicle_provision" CHECK (vehicle_provision_type IS NULL OR vehicle_provision_type IN ('DRIVER_PROVIDED', 'COMPANY_PROVIDED', 'OPTIONAL')),
  CONSTRAINT "chk_shipment_recurrence_link" CHECK ((recurring_id IS NULL AND recurring_run_id IS NULL AND recurring_slot_no IS NULL) OR (recurring_id IS NOT NULL AND recurring_run_id IS NOT NULL AND recurring_slot_no IS NOT NULL AND recurring_slot_no > 0 AND group_id IS NOT NULL)),
  CONSTRAINT "chk_shipment_trip_type" CHECK (trip_type IN ('ONE_WAY', 'ROUND_TRIP')),
  CONSTRAINT "chk_shipment_delivery_lng" CHECK (delivery_lng BETWEEN -180 AND 180),
  CONSTRAINT "chk_shipment_delivery_lat" CHECK (delivery_lat BETWEEN -90 AND 90),
  CONSTRAINT "chk_shipment_pickup_lng" CHECK (pickup_lng BETWEEN -180 AND 180),
  CONSTRAINT "chk_shipment_pickup_lat" CHECK (pickup_lat BETWEEN -90 AND 90),
  CONSTRAINT "chk_shipment_distance" CHECK (distance_km > 0),
  CONSTRAINT "chk_shipments_request_type" CHECK (request_type IN ('PERSONAL', 'COMPANY')),
  CONSTRAINT "chk_shipments_request_channel" CHECK (request_channel IN ('WEB', 'PHONE', 'OTHER')),
  CONSTRAINT "chk_shipments_status" CHECK (status IN ('REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'COMPLETED', 'CANCELLED')),
  CONSTRAINT "chk_shipment_required_vehicle_count" CHECK (required_vehicle_count = 1),
  CONSTRAINT "chk_shipment_requester" CHECK (((request_type = 'PERSONAL' AND sender_company_id IS NULL) OR (request_type = 'COMPANY' AND sender_company_id IS NOT NULL))),
  CONSTRAINT "chk_cargo_quantity" CHECK (cargo_quantity > 0),
  CONSTRAINT "chk_cargo_weight" CHECK (cargo_weight_kg > 0),
  CONSTRAINT "chk_shipment_vehicle_type" CHECK (required_vehicle_type IS NULL OR required_vehicle_type IN ('CARGO', 'BOX', 'WING_BODY', 'REFRIGERATED', 'FREEZER', 'REFRIGERATED_WING_BODY', 'FREEZER_WING_BODY')),
  CONSTRAINT "chk_shipment_required_tonnage" CHECK (required_tonnage IN (1.0, 1.4, 2.5, 3.5, 5.0, 8.0, 11.0, 14.0, 18.0, 25.0)),
  CONSTRAINT "chk_shipment_onboard_weight" CHECK (max_onboard_weight_kg > 0),
  CONSTRAINT "chk_shipment_onboard_le_total" CHECK (max_onboard_weight_kg <= cargo_weight_kg),
  CONSTRAINT "chk_shipment_weight_tonnage" CHECK (max_onboard_weight_kg <= required_tonnage * 1000),
  CONSTRAINT "chk_shipment_cargo_type" CHECK (cargo_type IN ('GENERAL_GOODS', 'FOOD_AGRI', 'CONSTRUCTION', 'FURNITURE_APPLIANCE', 'PACKAGED_MACHINERY', 'HOUSEHOLD', 'OTHER')),
  CONSTRAINT "chk_shipment_other_cargo_description" CHECK (cargo_type <> 'OTHER' OR length(trim(coalesce(cargo_description, ''))) > 0),
  CONSTRAINT "chk_shipment_packaging_type" CHECK (cargo_packaging_type IN ('PALLET', 'BOX', 'BUNDLE', 'SACK', 'TON_BAG', 'DRUM', 'ROLL', 'CRATE', 'UNPACKED', 'OTHER')),
  CONSTRAINT "chk_shipment_cargo_temperature" CHECK (cargo_temperature IN ('AMBIENT', 'CHILLED', 'FROZEN')),
  CONSTRAINT "chk_shipment_temperature_vehicle" CHECK (cargo_temperature = 'AMBIENT' OR (cargo_temperature = 'CHILLED' AND (required_vehicle_type IS NULL OR required_vehicle_type IN ('REFRIGERATED', 'REFRIGERATED_WING_BODY'))) OR (cargo_temperature = 'FROZEN' AND (required_vehicle_type IS NULL OR required_vehicle_type IN ('FREEZER', 'FREEZER_WING_BODY')))),
  CONSTRAINT "chk_shipment_excluded_cargo_version" CHECK (length(trim(excluded_cargo_notice_version)) > 0),
  CONSTRAINT "chk_shipment_payment_method" CHECK (payment_method IN ('RECEIPT', 'PREPAID', 'COD')),
  CONSTRAINT "chk_shipment_payment_status" CHECK (payment_status IS NULL OR payment_status IN ('WAITING', 'PAID')),
  CONSTRAINT "chk_shipment_paid_at" CHECK ((payment_status = 'PAID') = (paid_at IS NOT NULL) OR payment_status IS NULL),
  CONSTRAINT "uq_shipment_payment_token" UNIQUE ("payment_token"),
  CONSTRAINT "chk_shipment_pickup_lead" CHECK (pickup_at >= requested_at + interval '1 hour'),
  CONSTRAINT "chk_shipment_schedule" CHECK (delivery_at IS NULL OR delivery_at >= pickup_at),
  CONSTRAINT "chk_shipment_due" CHECK (delivery_due_at IS NULL OR delivery_due_at >= pickup_at),
  CONSTRAINT "chk_estimated_fare" CHECK (estimated_fare IS NULL OR estimated_fare >= 0),
  CONSTRAINT "chk_agreed_fare" CHECK (agreed_fare IS NULL OR agreed_fare >= 0)
);

CREATE TABLE "shipment_applications" (
  "vehicle_usage_type" varchar(20) CHECK (vehicle_usage_type IS NULL OR vehicle_usage_type IN ('DRIVER_PROVIDED','COMPANY_PROVIDED')),
  "shipment_application_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "shipment_id" bigint NOT NULL,
  "driver_id" bigint NOT NULL,
  "vehicle_id" bigint,
  "message" text,
  "status" varchar(20) NOT NULL DEFAULT 'PENDING',
  "applied_at" timestamp NOT NULL,
  "reviewed_by_user_id" bigint,
  "reviewed_at" timestamp,
  "rejection_reason" text,
  "withdrawn_at" timestamp,
  "cancelled_at" timestamp,
  "updated_at" timestamp,
  CONSTRAINT "chk_shipment_application_status" CHECK (status IN ('PENDING', 'SELECTED', 'REJECTED', 'WITHDRAWN', 'CANCELLED')),
  CONSTRAINT "chk_selected_application_vehicle" CHECK (status NOT IN ('SELECTED', 'CANCELLED') OR vehicle_id IS NOT NULL),
  CONSTRAINT "chk_application_cancelled_at" CHECK ((status = 'CANCELLED') = (cancelled_at IS NOT NULL)),
  CONSTRAINT "chk_application_withdrawn_at" CHECK ((status = 'WITHDRAWN') = (withdrawn_at IS NOT NULL))
);

CREATE TABLE "shipment_assignments" (
  "shipment_assignment_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "shipment_id" bigint NOT NULL,
  "driver_id" bigint NOT NULL,
  "vehicle_id" bigint NOT NULL,
  "shipment_application_id" bigint,
  "carrier_company_id" bigint,
  "company_member_id" bigint,
  "assigned_by_user_id" bigint NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'PENDING',
  "assigned_at" timestamp NOT NULL,
  "accepted_at" timestamp,
  "departed_at" timestamp,
  "picked_up_at" timestamp,
  "delivered_at" timestamp,
  "ended_at" timestamp,
  "cancellation_reason" text,
  CONSTRAINT "chk_shipment_assignment_status" CHECK (status IN ('PENDING', 'ACCEPTED', 'DEPARTED', 'PICKED_UP', 'DELIVERED', 'REJECTED', 'CANCELLED', 'COMPLETED')),
  CONSTRAINT "chk_shipment_assignment_period" CHECK (ended_at IS NULL OR ended_at >= assigned_at)
);

CREATE TABLE "recurring_shipments" (
  "recurring_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "template_shipment_id" bigint NOT NULL,
  "repeat_days" varchar(27) NOT NULL,
  "pickup_time" time NOT NULL,
  "start_date" date NOT NULL,
  "end_date" date NOT NULL,
  "vehicle_count" int NOT NULL DEFAULT 1,
  "preferred_driver_id" bigint,
  "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
  "created_by_user_id" bigint NOT NULL,
  "excluded_cargo_confirmed_at" timestamp NOT NULL,
  "excluded_cargo_notice_version" varchar(20) NOT NULL,
  "created_at" timestamp NOT NULL,
  "updated_at" timestamp,
  CONSTRAINT "chk_recurring_days" CHECK (repeat_days ~ '^(MON|TUE|WED|THU|FRI|SAT|SUN)(,(MON|TUE|WED|THU|FRI|SAT|SUN))*$'),
  CONSTRAINT "chk_recurring_period" CHECK (end_date >= start_date),
  CONSTRAINT "chk_recurring_vehicle_count" CHECK (vehicle_count > 0),
  CONSTRAINT "chk_recurring_status" CHECK (status IN ('ACTIVE', 'PAUSED', 'ENDED')),
  CONSTRAINT "chk_recurring_excluded_cargo_version" CHECK (length(trim(excluded_cargo_notice_version)) > 0)
);

CREATE TABLE "recurring_shipment_runs" (
  "recurring_run_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "recurring_id" bigint NOT NULL,
  "service_date" date NOT NULL,
  "group_id" uuid NOT NULL,
  "source_exception_id" bigint,
  "planned_pickup_time" time NOT NULL,
  "planned_vehicle_count" int NOT NULL,
  "created_at" timestamp NOT NULL,
  CONSTRAINT "chk_run_planned_count" CHECK (planned_vehicle_count > 0)
);

CREATE TABLE "shipment_stops" (
  "stop_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "shipment_id" bigint NOT NULL,
  "seq" int NOT NULL,
  "stop_type" varchar(20) NOT NULL,
  "address" varchar(255) NOT NULL,
  "detail_address" varchar(255),
  "zonecode" varchar(10) NOT NULL,
  "sido" varchar(30) NOT NULL,
  "sigungu" varchar(50) NOT NULL,
  "lat" decimal(10,7) NOT NULL,
  "lng" decimal(10,7) NOT NULL,
  "contact_name" varchar(100) NOT NULL,
  "contact_phone" varchar(20) NOT NULL,
  "memo" text,
  "scheduled_at" timestamp NOT NULL,
  CONSTRAINT "chk_stop_seq" CHECK (seq BETWEEN 1 AND 2),
  CONSTRAINT "chk_stop_type" CHECK (stop_type IN ('PICKUP', 'DROPOFF', 'BOTH')),
  CONSTRAINT "chk_stop_lat" CHECK (lat BETWEEN -90 AND 90),
  CONSTRAINT "chk_stop_lng" CHECK (lng BETWEEN -180 AND 180)
);

CREATE TABLE "shipment_cargo_items" (
  "cargo_item_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "shipment_id" bigint NOT NULL,
  "name" varchar(150) NOT NULL,
  "description" text,
  "weight_kg" decimal(10,2) NOT NULL,
  "quantity" int NOT NULL,
  "quantity_unit" varchar(20) NOT NULL,
  "pickup_stop_id" bigint,
  "delivery_stop_id" bigint,
  "created_at" timestamp NOT NULL,
  "returns_to_origin" boolean NOT NULL DEFAULT false,
  CONSTRAINT "chk_cargo_item_return_route" CHECK (NOT returns_to_origin OR delivery_stop_id IS NULL),
  CONSTRAINT "chk_cargo_item_weight" CHECK (weight_kg > 0),
  CONSTRAINT "chk_cargo_item_quantity" CHECK (quantity > 0),
  CONSTRAINT "chk_cargo_item_quantity_unit" CHECK (quantity_unit IN ('PALLET', 'BOX', 'BUNDLE', 'SACK', 'TON_BAG', 'DRUM', 'ROLL', 'CRATE', 'UNPACKED', 'OTHER')),
  CONSTRAINT "chk_cargo_item_route" CHECK (pickup_stop_id IS NULL OR delivery_stop_id IS NULL OR pickup_stop_id <> delivery_stop_id)
);

CREATE TABLE "shipment_stop_executions" (
  "stop_execution_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "shipment_assignment_id" bigint NOT NULL,
  "shipment_id" bigint NOT NULL,
  "visit_role" varchar(20) NOT NULL,
  "stop_id" bigint,
  "arrived_at" timestamp,
  "completed_at" timestamp,
  "receiver_name" varchar(100),
  "recorded_by_user_id" bigint,
  "memo" text,
  "created_at" timestamp NOT NULL,
  CONSTRAINT "chk_execution_role" CHECK (visit_role IN ('PICKUP', 'STOP', 'DELIVERY', 'RETURN')),
  CONSTRAINT "chk_execution_stop" CHECK ((visit_role = 'STOP' AND stop_id IS NOT NULL) OR (visit_role IN ('PICKUP', 'DELIVERY', 'RETURN') AND stop_id IS NULL)),
  CONSTRAINT "chk_execution_completion" CHECK (completed_at IS NULL OR (arrived_at IS NOT NULL AND completed_at >= arrived_at)),
  CONSTRAINT "chk_execution_delivery_receiver" CHECK (visit_role NOT IN ('DELIVERY', 'RETURN') OR completed_at IS NULL OR length(trim(coalesce(receiver_name, ''))) > 0)
);

CREATE TABLE "shipment_cargo_operations" (
  "cargo_operation_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "stop_execution_id" bigint NOT NULL,
  "cargo_item_id" bigint NOT NULL,
  "shipment_id" bigint NOT NULL,
  "operation_type" varchar(20) NOT NULL,
  "weight_kg" decimal(10,2) NOT NULL,
  "quantity" int NOT NULL,
  "performed_at" timestamp NOT NULL,
  "performed_by_user_id" bigint,
  "memo" text,
  CONSTRAINT "chk_cargo_operation_type" CHECK (operation_type IN ('LOAD', 'UNLOAD')),
  CONSTRAINT "chk_cargo_operation_weight" CHECK (weight_kg > 0),
  CONSTRAINT "chk_cargo_operation_quantity" CHECK (quantity > 0)
);

CREATE TABLE "recurring_shipment_offers" (
  "offer_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "shipment_id" bigint NOT NULL,
  "driver_id" bigint NOT NULL,
  "offered_at" timestamp NOT NULL,
  "expires_at" timestamp NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'PENDING',
  "responded_at" timestamp,
  "closed_at" timestamp,
  "shipment_assignment_id" bigint,
  "created_by_user_id" bigint,
  CONSTRAINT "chk_offer_status" CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CANCELLED')),
  CONSTRAINT "chk_offer_deadline" CHECK (expires_at > offered_at),
  CONSTRAINT "chk_offer_response" CHECK ((status IN ('ACCEPTED', 'REJECTED') AND responded_at IS NOT NULL AND responded_at >= offered_at AND responded_at <= expires_at) OR (status NOT IN ('ACCEPTED', 'REJECTED') AND responded_at IS NULL)),
  CONSTRAINT "chk_offer_closed" CHECK ((status = 'PENDING' AND closed_at IS NULL) OR (status <> 'PENDING' AND closed_at IS NOT NULL AND closed_at >= offered_at)),
  CONSTRAINT "chk_offer_expiry" CHECK (status <> 'EXPIRED' OR closed_at >= expires_at),
  CONSTRAINT "chk_offer_assignment" CHECK ((status = 'ACCEPTED' AND shipment_assignment_id IS NOT NULL) OR (status <> 'ACCEPTED' AND shipment_assignment_id IS NULL))
);

CREATE TABLE "recurring_shipment_exceptions" (
  "exception_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "recurring_id" bigint NOT NULL,
  "service_date" date NOT NULL,
  "exception_type" varchar(20) NOT NULL,
  "pickup_time" time,
  "vehicle_count" int,
  "reason" text,
  "created_by_user_id" bigint,
  "created_at" timestamp NOT NULL,
  "updated_at" timestamp,
  CONSTRAINT "chk_recurring_exception_type" CHECK (exception_type IN ('SKIP', 'EXTRA', 'OVERRIDE')),
  CONSTRAINT "chk_exception_vehicle_count" CHECK (vehicle_count IS NULL OR vehicle_count > 0),
  CONSTRAINT "chk_exception_skip" CHECK (exception_type <> 'SKIP' OR (pickup_time IS NULL AND vehicle_count IS NULL)),
  CONSTRAINT "chk_exception_override" CHECK (exception_type <> 'OVERRIDE' OR pickup_time IS NOT NULL OR vehicle_count IS NOT NULL)
);

CREATE TABLE "shipment_status_histories" (
  "history_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "target_type" varchar(20) NOT NULL,
  "shipment_id" bigint NOT NULL,
  "shipment_assignment_id" bigint,
  "from_status" varchar(30),
  "to_status" varchar(30) NOT NULL,
  "changed_by_type" varchar(20) NOT NULL,
  "changed_by_user_id" bigint,
  "reason" text,
  "changed_at" timestamp NOT NULL,
  CONSTRAINT "chk_history_target_type" CHECK (target_type IN ('SHIPMENT', 'ASSIGNMENT')),
  CONSTRAINT "chk_history_target" CHECK ((target_type = 'SHIPMENT') = (shipment_assignment_id IS NULL)),
  CONSTRAINT "chk_history_changed_by_type" CHECK (changed_by_type IN ('USER', 'SYSTEM')),
  CONSTRAINT "chk_history_changed_by" CHECK ((changed_by_type = 'USER') = (changed_by_user_id IS NOT NULL)),
  CONSTRAINT "chk_history_status_changed" CHECK (from_status IS NULL OR from_status <> to_status),
  CONSTRAINT "chk_history_status_values" CHECK ((target_type = 'SHIPMENT' AND to_status IN ('REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'COMPLETED', 'CANCELLED') AND (from_status IS NULL OR from_status IN ('REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'COMPLETED', 'CANCELLED'))) OR (target_type = 'ASSIGNMENT' AND to_status IN ('PENDING', 'ACCEPTED', 'DEPARTED', 'PICKED_UP', 'DELIVERED', 'REJECTED', 'CANCELLED', 'COMPLETED') AND (from_status IS NULL OR from_status IN ('PENDING', 'ACCEPTED', 'DEPARTED', 'PICKED_UP', 'DELIVERED', 'REJECTED', 'CANCELLED', 'COMPLETED')))),
  CONSTRAINT "chk_history_cancel_reason" CHECK (to_status NOT IN ('CANCELLED', 'REJECTED') OR length(trim(coalesce(reason, ''))) > 0)
);

CREATE TABLE "settlements" (
  "settlement_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "shipment_assignment_id" bigint UNIQUE NOT NULL,
  "shipment_id" bigint NOT NULL,
  "driver_id" bigint NOT NULL,
  "payee_company_id" bigint,
  "fare_amount" decimal(12,2) NOT NULL,
  "commission_rate" decimal(5,4) NOT NULL,
  "commission_amount" decimal(12,2) NOT NULL,
  "driver_payout_amount" decimal(12,2) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'PENDING',
  "confirmed_at" timestamp,
  "paid_at" timestamp,
  "hold_reason" text,
  "cancel_reason" text,
  "created_at" timestamp NOT NULL,
  "updated_at" timestamp,
  CONSTRAINT "chk_settlement_amounts" CHECK (fare_amount >= 0 AND commission_amount >= 0 AND driver_payout_amount >= 0),
  CONSTRAINT "chk_settlement_rate" CHECK (commission_rate BETWEEN 0 AND 1),
  CONSTRAINT "chk_settlement_sum" CHECK (commission_amount + driver_payout_amount = fare_amount),
  CONSTRAINT "chk_settlement_status" CHECK (status IN ('PENDING', 'CONFIRMED', 'PAID', 'ON_HOLD', 'CANCELLED')),
  CONSTRAINT "chk_settlement_confirmed" CHECK (status NOT IN ('CONFIRMED', 'PAID') OR confirmed_at IS NOT NULL),
  CONSTRAINT "chk_settlement_paid" CHECK ((status = 'PAID') = (paid_at IS NOT NULL)),
  CONSTRAINT "chk_settlement_paid_after_confirm" CHECK (paid_at IS NULL OR paid_at >= confirmed_at),
  CONSTRAINT "chk_settlement_hold_reason" CHECK (status <> 'ON_HOLD' OR length(trim(coalesce(hold_reason, ''))) > 0),
  CONSTRAINT "chk_settlement_cancel_reason" CHECK (status <> 'CANCELLED' OR length(trim(coalesce(cancel_reason, ''))) > 0)
);

CREATE TABLE "notifications" (
  "notification_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "user_id" bigint NOT NULL,
  "type" varchar(40) NOT NULL,
  "title" varchar(100) NOT NULL,
  "body" text NOT NULL,
  "shipment_id" bigint,
  "read_at" timestamp,
  "created_at" timestamp NOT NULL,
  CONSTRAINT "chk_notification_type" CHECK (type IN ('APPLICATION_RECEIVED', 'APPLICATION_SELECTED', 'APPLICATION_REJECTED', 'ASSIGNMENT_CANCELLED', 'SHIPMENT_STATUS_CHANGED', 'RECURRING_OFFER', 'VERIFICATION_RESULT', 'LICENSE_EXPIRING', 'SETTLEMENT_PAID', 'NOTICE')),
  CONSTRAINT "chk_notification_text" CHECK (length(trim(title)) > 0 AND length(trim(body)) > 0),
  CONSTRAINT "chk_notification_read" CHECK (read_at IS NULL OR read_at >= created_at)
);

CREATE TABLE "ratings" (
  "rating_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "shipment_assignment_id" bigint NOT NULL,
  "shipment_id" bigint NOT NULL,
  "direction" varchar(30) NOT NULL,
  "rater_user_id" bigint NOT NULL,
  "rated_user_id" bigint NOT NULL,
  "score" smallint NOT NULL,
  "comment" text,
  "created_at" timestamp NOT NULL,
  CONSTRAINT "chk_rating_direction" CHECK (direction IN ('SHIPPER_TO_DRIVER', 'DRIVER_TO_SHIPPER')),
  CONSTRAINT "chk_rating_score" CHECK (score BETWEEN 1 AND 5),
  CONSTRAINT "chk_rating_not_self" CHECK (rater_user_id <> rated_user_id)
);

CREATE TABLE "user_blocks" (
  "block_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "blocker_user_id" bigint NOT NULL,
  "blocked_user_id" bigint NOT NULL,
  "reason" text,
  "created_at" timestamp NOT NULL,
  "released_at" timestamp,
  CONSTRAINT "chk_block_not_self" CHECK (blocker_user_id <> blocked_user_id),
  CONSTRAINT "chk_block_period" CHECK (released_at IS NULL OR released_at >= created_at)
);

CREATE UNIQUE INDEX "ux_users_email_lower" ON "users" ((lower(email)));

CREATE INDEX ON "driver_applications" ("driver_id", "created_at");

CREATE INDEX ON "driver_applications" ("status", "submitted_at");

CREATE INDEX ON "verification_documents" ("application_id", "status");

CREATE INDEX ON "verification_documents" ("driver_id", "document_type");

CREATE INDEX ON "verification_documents" ("vehicle_id", "document_type");

CREATE INDEX ON "verification_documents" ("company_id", "document_type");

CREATE INDEX ON "saved_locations" ("owner_user_id");

CREATE INDEX ON "saved_locations" ("owner_company_id");

CREATE UNIQUE INDEX "ux_shipment_recurring_slot" ON "shipments" ("recurring_run_id", "recurring_slot_no");

CREATE INDEX "ix_shipments_recurring_id" ON "shipments" ("recurring_id");

CREATE INDEX ON "shipments" ("delivery_location_id");

CREATE INDEX ON "shipments" ("pickup_location_id");

CREATE INDEX "ix_shipments_group_id" ON "shipments" ("group_id");

CREATE INDEX ON "shipments" ("sender_user_id", "requested_at");

CREATE INDEX ON "shipments" ("sender_company_id", "requested_at");

CREATE INDEX ON "shipments" ("status", "pickup_at");

CREATE INDEX ON "shipment_applications" ("shipment_id", "driver_id");

CREATE UNIQUE INDEX ON "shipment_applications" ("shipment_application_id", "shipment_id", "driver_id", "vehicle_id");

CREATE INDEX ON "shipment_applications" ("shipment_id", "status");

CREATE INDEX ON "shipment_applications" ("driver_id", "status");

CREATE UNIQUE INDEX "ux_assignment_shipment_link" ON "shipment_assignments" ("shipment_assignment_id", "shipment_id");

CREATE UNIQUE INDEX "ux_assignment_driver_link" ON "shipment_assignments" ("shipment_assignment_id", "shipment_id", "driver_id");

CREATE INDEX ON "shipment_assignments" ("shipment_id", "status");

CREATE INDEX ON "shipment_assignments" ("driver_id", "status");

CREATE INDEX ON "shipment_assignments" ("vehicle_id", "status");

CREATE INDEX ON "shipment_assignments" ("shipment_application_id");

CREATE INDEX "ix_recurring_template" ON "recurring_shipments" ("template_shipment_id");

CREATE INDEX "ix_recurring_driver" ON "recurring_shipments" ("preferred_driver_id");

CREATE INDEX "ix_recurring_schedule" ON "recurring_shipments" ("status", "start_date", "end_date");

CREATE INDEX ON "recurring_shipment_runs" ("source_exception_id", "recurring_id", "service_date");

CREATE UNIQUE INDEX "ux_recurring_run_date" ON "recurring_shipment_runs" ("recurring_id", "service_date");

CREATE UNIQUE INDEX "ux_recurring_run_group" ON "recurring_shipment_runs" ("group_id");

CREATE UNIQUE INDEX "ux_recurring_run_link" ON "recurring_shipment_runs" ("recurring_run_id", "recurring_id", "group_id");

CREATE UNIQUE INDEX "ux_stop_shipment_link" ON "shipment_stops" ("stop_id", "shipment_id");

CREATE UNIQUE INDEX "ux_shipment_stop_seq" ON "shipment_stops" ("shipment_id", "seq");

CREATE INDEX ON "shipment_cargo_items" ("shipment_id");

CREATE INDEX ON "shipment_cargo_items" ("pickup_stop_id", "shipment_id");

CREATE INDEX ON "shipment_cargo_items" ("delivery_stop_id", "shipment_id");

CREATE UNIQUE INDEX "ux_cargo_item_shipment" ON "shipment_cargo_items" ("cargo_item_id", "shipment_id");

CREATE UNIQUE INDEX "ux_stop_execution_shipment" ON "shipment_stop_executions" ("stop_execution_id", "shipment_id");

CREATE INDEX ON "shipment_stop_executions" ("shipment_assignment_id", "shipment_id");

CREATE INDEX ON "shipment_stop_executions" ("stop_id", "shipment_id");

CREATE UNIQUE INDEX "ux_cargo_operation_once" ON "shipment_cargo_operations" ("stop_execution_id", "cargo_item_id", "operation_type");

CREATE INDEX ON "shipment_cargo_operations" ("cargo_item_id", "shipment_id");

CREATE UNIQUE INDEX "ux_recurring_offer_attempt" ON "recurring_shipment_offers" ("shipment_id", "driver_id", "offered_at");

CREATE INDEX ON "recurring_shipment_offers" ("status", "expires_at");

CREATE INDEX ON "recurring_shipment_offers" ("driver_id", "status");

CREATE INDEX ON "recurring_shipment_offers" ("shipment_assignment_id", "shipment_id", "driver_id");

CREATE UNIQUE INDEX "ux_recurring_exception_date" ON "recurring_shipment_exceptions" ("recurring_id", "service_date");

CREATE UNIQUE INDEX "ux_recurring_exception_link" ON "recurring_shipment_exceptions" ("exception_id", "recurring_id", "service_date");

CREATE INDEX ON "shipment_status_histories" ("shipment_id", "changed_at");

CREATE INDEX ON "shipment_status_histories" ("shipment_assignment_id", "changed_at");

CREATE INDEX ON "settlements" ("driver_id", "status");

CREATE INDEX ON "settlements" ("status", "created_at");

CREATE INDEX ON "settlements" ("shipment_assignment_id", "shipment_id", "driver_id");

CREATE INDEX ON "notifications" ("user_id", "read_at", "created_at");

CREATE UNIQUE INDEX "ux_rating_once" ON "ratings" ("shipment_assignment_id", "direction");

CREATE INDEX ON "ratings" ("rated_user_id", "created_at");

CREATE INDEX ON "user_blocks" ("blocker_user_id", "released_at");

CREATE INDEX ON "user_blocks" ("blocked_user_id", "released_at");

COMMENT ON COLUMN "users"."phone_verified_at" IS '현재 번호 인증 완료 시각. 번호 변경 시 NULL로 초기화';

COMMENT ON COLUMN "users"."is_driver" IS '기사 역할 여부. 운송 승인 여부와 별개';

COMMENT ON COLUMN "users"."is_platform_admin" IS '서버에서만 부여';

COMMENT ON COLUMN "users"."status" IS 'ACTIVE / SUSPENDED / WITHDRAWN';

COMMENT ON COLUMN "users"."withdrawn_at" IS '탈퇴 시각 (S6). 거래 기록 보관 기간 계산 기준';

COMMENT ON COLUMN "users"."terms_agreed_at" IS '이용약관 동의 시각';

COMMENT ON COLUMN "users"."terms_version" IS '동의한 이용약관 버전 (예: 2026-11-06)';

COMMENT ON COLUMN "users"."privacy_agreed_at" IS '개인정보 수집 · 이용 동의 시각';

COMMENT ON COLUMN "users"."privacy_version" IS '동의한 개인정보 수집 · 이용 문구 버전';

COMMENT ON COLUMN "users"."token_version" IS '토큰 무효화 버전 (S5). 로그아웃 · 비밀번호 변경 · 재설정 · 탈퇴 시 +1';

COMMENT ON COLUMN "drivers"."license_expiry_date" IS '관리 대상 면허 갱신 또는 적성검사 기한';

COMMENT ON COLUMN "drivers"."operates_independently" IS '승인된 개인사업 운송 여부';

COMMENT ON COLUMN "drivers"."independent_business_company_id" IS '본인 개인사업체. companies에 등록';

COMMENT ON COLUMN "drivers"."verification_status" IS 'NOT_APPROVED / APPROVED / SUSPENDED';

COMMENT ON COLUMN "drivers"."is_drivable" IS '본인의 운행 가능 설정. 심사 승인과 별개';

COMMENT ON COLUMN "companies"."business_type" IS 'SOLE_PROPRIETOR / CORPORATION';

COMMENT ON COLUMN "companies"."is_shipper" IS '화주 사업체 여부';

COMMENT ON COLUMN "companies"."is_carrier" IS '운송 사업체 여부';

COMMENT ON COLUMN "companies"."status" IS 'ACTIVE / SUSPENDED / CLOSED';

COMMENT ON COLUMN "company_members"."affiliation_type" IS '회사별 운전자 관계: DIRECT / JIIP. 일반 담당자는 NULL';

COMMENT ON COLUMN "company_members"."status" IS 'PENDING / ACTIVE / REJECTED / LEFT';

COMMENT ON COLUMN "company_member_roles"."role" IS 'ADMIN / DISPATCHER / REQUESTER / DRIVER';

COMMENT ON COLUMN "driver_applications"."application_kind" IS 'INITIAL / CHANGE / RENEWAL';

COMMENT ON COLUMN "driver_applications"."requested_type" IS 'INDIVIDUAL / COMPANY / HYBRID';

COMMENT ON COLUMN "driver_applications"."independent_business_company_id" IS '개인 또는 혼합 신청의 본인 사업체';

COMMENT ON COLUMN "driver_applications"."company_member_id" IS '회사 소속 또는 혼합 신청의 소속 관계';

COMMENT ON COLUMN "driver_applications"."vehicle_id" IS '회사 차량 배정 전에는 NULL 가능';

COMMENT ON COLUMN "driver_applications"."status" IS 'DRAFT / PENDING / APPROVED / REJECTED / WITHDRAWN';

COMMENT ON COLUMN "vehicles"."owner_type" IS 'USER / COMPANY';

COMMENT ON COLUMN "vehicles"."vehicle_type" IS 'CARGO / BOX / WING_BODY / REFRIGERATED / FREEZER / REFRIGERATED_WING_BODY / FREEZER_WING_BODY / DUAL_TEMP_BOX / DUAL_TEMP_WING_BODY';

COMMENT ON COLUMN "vehicles"."tonnage" IS '톤 단위';

COMMENT ON COLUMN "vehicles"."verification_status" IS 'NOT_APPROVED / APPROVED / SUSPENDED';

COMMENT ON COLUMN "vehicles"."verified_by_user_id" IS '자동 심사 시 NULL';

COMMENT ON COLUMN "vehicles"."status" IS 'AVAILABLE / MAINTENANCE / INACTIVE';

COMMENT ON COLUMN "vehicle_assignments"."company_member_id" IS '회사 소속으로 사용하는 경우 지정';

COMMENT ON COLUMN "vehicle_inspections"."result" IS 'PASS / FAIL / PENDING';

COMMENT ON COLUMN "verification_documents"."target_type" IS 'DRIVER / VEHICLE / COMPANY';

COMMENT ON COLUMN "verification_documents"."application_id" IS '기사 등록 심사 신청에 연결';

COMMENT ON COLUMN "verification_documents"."document_type" IS 'DRIVER_LICENSE / FREIGHT_CERTIFICATE / BUSINESS_REGISTRATION / TRANSPORT_LICENSE / VEHICLE_REGISTRATION / INSURANCE / INSPECTION / OTHER';

COMMENT ON COLUMN "verification_documents"."storage_key" IS '비공개 파일 저장소 식별자';

COMMENT ON COLUMN "verification_documents"."status" IS 'PENDING / APPROVED / REJECTED';

COMMENT ON COLUMN "saved_locations"."zonecode" IS '주소 검색 결과. 요청에 복사되므로 필수 (3-5)';

COMMENT ON COLUMN "shipments"."title" IS '공고 제목 (선택). NULL = 제목 없음 → 목록은 경로로 표시. 빈 문자열 불가';

COMMENT ON COLUMN "shipments"."load_type" IS 'EXCLUSIVE / SHARED_ALLOWED. 혼적 허용은 동의 조건이며 실제 혼적 운행 묶음은 별도';

COMMENT ON COLUMN "shipments"."vehicle_provision_type" IS '차량 제공 방식 (선택): DRIVER_PROVIDED(기사 차량) / COMPANY_PROVIDED(회사 차량). NULL = 무관 (차종 무관과 같은 뜻)';

COMMENT ON COLUMN "shipments"."group_id" IS '여러 차량 요청을 묶는 공통 ID. 단독 요청은 NULL. 서버에서 UUID 생성';

COMMENT ON COLUMN "shipments"."trip_type" IS 'ONE_WAY(편도, 기본) / ROUND_TRIP(왕복: delivery는 납품지, 복귀지는 pickup)';

COMMENT ON COLUMN "shipments"."request_type" IS 'PERSONAL / COMPANY';

COMMENT ON COLUMN "shipments"."sender_user_id" IS '실제 요청한 화주 또는 회사 담당자';

COMMENT ON COLUMN "shipments"."created_by_user_id" IS '실제 등록한 사용자';

COMMENT ON COLUMN "shipments"."request_channel" IS 'WEB / PHONE / OTHER';

COMMENT ON COLUMN "shipments"."pickup_location_id" IS '어느 주소록에서 왔는지. 직접 검색이면 NULL';

COMMENT ON COLUMN "shipments"."pickup_memo" IS '상차지 안내. 주소록 notes를 복사해 채울 수 있음';

COMMENT ON COLUMN "shipments"."delivery_location_id" IS '어느 주소록에서 왔는지. 직접 검색이면 NULL';

COMMENT ON COLUMN "shipments"."delivery_memo" IS '하차지 안내. 예: 하차 예약 09~16시, 출입 등록 필요';

COMMENT ON COLUMN "shipments"."cargo_type" IS '품목: GENERAL_GOODS / FOOD_AGRI / CONSTRUCTION / FURNITURE_APPLIANCE / PACKAGED_MACHINERY / HOUSEHOLD / OTHER';

COMMENT ON COLUMN "shipments"."cargo_description" IS '품명 자유 입력 (예: 볼트 M8). 품목이 OTHER면 필수';

COMMENT ON COLUMN "shipments"."cargo_packaging_type" IS '포장 형태: PALLET / BOX / BUNDLE / SACK / TON_BAG / DRUM / ROLL / CRATE / UNPACKED / OTHER';

COMMENT ON COLUMN "shipments"."cargo_quantity" IS '포장 단위 수량';

COMMENT ON COLUMN "shipments"."cargo_weight_kg" IS '총 화물 무게: 모든 상차 항목 합계. 직행이면 실린 무게 그대로';

COMMENT ON COLUMN "shipments"."max_onboard_weight_kg" IS '구간별 최대 동시 적재량: 출발 → 경유지 → 도착 각 구간에 실린 무게 중 가장 큰 값. 서버가 화물 항목으로 계산. 톤수 비교 기준';

COMMENT ON COLUMN "shipments"."cargo_temperature" IS '온도: AMBIENT(상온) / CHILLED(냉장) / FROZEN(냉동). 기본값 없음 → 화주가 반드시 선택';

COMMENT ON COLUMN "shipments"."is_fragile" IS '취급 주의: 파손 주의';

COMMENT ON COLUMN "shipments"."is_non_stackable" IS '취급 주의: 위로 쌓기 금지';

COMMENT ON COLUMN "shipments"."keep_dry" IS '취급 주의: 습기 주의';

COMMENT ON COLUMN "shipments"."excluded_cargo_confirmed_at" IS '화주가 "취급 불가 화물 아님"에 체크한 시각';

COMMENT ON COLUMN "shipments"."excluded_cargo_notice_version" IS '체크 당시 확인 문구 버전 (예: 2026-11-06). 문구 원문은 버전별로 코드·문서에 보관';

COMMENT ON COLUMN "shipments"."required_vehicle_type" IS 'CARGO / BOX / WING_BODY / REFRIGERATED / FREEZER / REFRIGERATED_WING_BODY / FREEZER_WING_BODY. NULL은 해당 운송 온도 안에서 차종 무관';

COMMENT ON COLUMN "shipments"."required_tonnage" IS '1.0 / 1.4 / 2.5 / 3.5 / 5.0 / 8.0 / 11.0 / 14.0 / 18.0 / 25.0 중 하나. 무관 없음';

COMMENT ON COLUMN "shipments"."required_vehicle_count" IS '이 요청 행의 필요 차량 대수. 항상 1. 여러 대는 같은 group_id로 요청 행을 생성';

COMMENT ON COLUMN "shipments"."distance_km" IS '출발지 → 경유지 → 최종 도착지 전체 경로의 예상 도로 주행 거리(km). 왕복은 복귀까지 포함. 좌표로 자동 계산 (직선거리 × 1.3, 지도 키가 없으면 직접 입력)';

COMMENT ON COLUMN "shipments"."requires_driver_loading" IS '기사 상하차 작업 필요 여부';

COMMENT ON COLUMN "shipments"."pickup_at" IS '상차 예정 일시';

COMMENT ON COLUMN "shipments"."delivery_at" IS '하차 예정 일시';

COMMENT ON COLUMN "shipments"."delivery_due_at" IS '전체 운송 완료 기한. 편도는 납품 기한, 왕복은 출발지 복귀 기한.';

COMMENT ON COLUMN "shipments"."return_at" IS '예상 복귀 일시. 현재 미사용으로 NULL 유지.';

COMMENT ON COLUMN "shipments"."agreed_fare" IS '배차 확정 시점의 최종 운임 (견적 협의 단계는 없음). 기사 지급액과 별개';

COMMENT ON COLUMN "shipments"."payment_method" IS '결제 방식 (B3): RECEIPT(인수증 · 후불) / PREPAID(선불) / COD(착불). 기본값 없음 → 화주가 반드시 선택';

COMMENT ON COLUMN "shipments"."is_urgent" IS '긴급 운송 여부 (B3)';

COMMENT ON COLUMN "shipments"."status" IS 'REQUESTED(배차 대기 · 기사에게 공개) / ASSIGNED / PICKED_UP / DELIVERED / COMPLETED / CANCELLED. 견적 협의 단계 없음 (운임은 서버 자동 계산)';

COMMENT ON COLUMN "shipment_applications"."vehicle_id" IS '개인 차량으로 지원 시 지정 가능. 회사 차량은 선정 시 지정 가능';

COMMENT ON COLUMN "shipment_applications"."message" IS '담당자에게 전달할 내용';

COMMENT ON COLUMN "shipment_applications"."status" IS 'PENDING / SELECTED / REJECTED / WITHDRAWN / CANCELLED. CANCELLED = 선정 후 배차가 취소됨';

COMMENT ON COLUMN "shipment_applications"."cancelled_at" IS '선정된 지원서의 배차가 취소된 시각';

COMMENT ON COLUMN "shipment_assignments"."shipment_application_id" IS '기사 신청을 선정한 배차면 연결. 회사 직접 배차면 NULL';

COMMENT ON COLUMN "shipment_assignments"."carrier_company_id" IS '운송 수행 사업체. 기사 본인의 개인사업체도 연결 가능';

COMMENT ON COLUMN "shipment_assignments"."company_member_id" IS '해당 회사 소속으로 배차한 경우 지정';

COMMENT ON COLUMN "shipment_assignments"."status" IS 'PENDING / ACCEPTED / DEPARTED / PICKED_UP / DELIVERED / REJECTED / CANCELLED / COMPLETED';

COMMENT ON COLUMN "shipment_assignments"."departed_at" IS '실제 출발 시각';

COMMENT ON COLUMN "shipment_assignments"."picked_up_at" IS '실제 상차 완료 시각';

COMMENT ON COLUMN "shipment_assignments"."delivered_at" IS '실제 하차 완료 시각';

COMMENT ON COLUMN "recurring_shipments"."created_by_user_id" IS '정기 배송 규칙을 만든 사람';

COMMENT ON COLUMN "recurring_shipments"."excluded_cargo_confirmed_at" IS '규칙을 만들 때 "취급 불가 화물 아님"에 체크한 시각 (1-5). 자동 생성 요청에 복사';

COMMENT ON COLUMN "recurring_shipments"."excluded_cargo_notice_version" IS '체크 당시 확인 문구 버전. 자동 생성 요청에 복사';

COMMENT ON COLUMN "recurring_shipment_runs"."source_exception_id" IS '생성 시 적용한 날짜 예외';

COMMENT ON COLUMN "recurring_shipment_runs"."planned_pickup_time" IS '생성 시 확정한 시각 스냅샷 (기본 규칙 + 날짜 예외 적용 결과)';

COMMENT ON COLUMN "recurring_shipment_runs"."planned_vehicle_count" IS '생성 시 확정한 대수 스냅샷 (기본 규칙 + 날짜 예외 적용 결과)';

COMMENT ON COLUMN "shipment_stops"."zonecode" IS '주소 검색 결과 (3-5와 같은 규칙)';

COMMENT ON COLUMN "shipment_cargo_items"."weight_kg" IS 'shipments.cargo_weight_kg와 같은 자리수 (합계가 정확히 맞도록)';

COMMENT ON COLUMN "shipment_cargo_items"."quantity" IS 'shipments.cargo_quantity와 같은 정수';

COMMENT ON COLUMN "shipment_cargo_items"."quantity_unit" IS 'PALLET / BOX / BUNDLE / SACK / TON_BAG / DRUM / ROLL / CRATE / UNPACKED / OTHER. shipments.cargo_packaging_type과 같은 값';

COMMENT ON COLUMN "shipment_cargo_items"."pickup_stop_id" IS 'NULL이면 최초 상차지. 복귀 화물은 NULL이면 납품지에서 상차';

COMMENT ON COLUMN "shipment_cargo_items"."delivery_stop_id" IS 'NULL이면 납품지. returns_to_origin이면 출발지 복귀 시 하차';

COMMENT ON COLUMN "shipment_stop_executions"."visit_role" IS 'PICKUP / STOP / DELIVERY / RETURN';

COMMENT ON COLUMN "shipment_stop_executions"."stop_id" IS 'STOP일 때 경유지. 최초 상차/납품/복귀는 NULL';

COMMENT ON COLUMN "shipment_cargo_operations"."operation_type" IS 'LOAD / UNLOAD';

COMMENT ON COLUMN "shipment_cargo_operations"."weight_kg" IS 'shipments.cargo_weight_kg와 같은 자리수 (합계가 정확히 맞도록)';

COMMENT ON COLUMN "shipment_cargo_operations"."quantity" IS 'shipments.cargo_quantity와 같은 정수';

COMMENT ON COLUMN "recurring_shipment_offers"."status" IS 'PENDING / ACCEPTED / REJECTED / EXPIRED / CANCELLED';

COMMENT ON COLUMN "recurring_shipment_exceptions"."exception_type" IS 'SKIP / EXTRA / OVERRIDE';

COMMENT ON COLUMN "recurring_shipment_exceptions"."pickup_time" IS 'NULL이면 정기 규칙의 상차 시각 사용';

COMMENT ON COLUMN "recurring_shipment_exceptions"."vehicle_count" IS 'NULL이면 정기 규칙의 차량 대수 사용';

COMMENT ON COLUMN "shipment_status_histories"."target_type" IS 'SHIPMENT(요청) / ASSIGNMENT(배차)';

COMMENT ON COLUMN "shipment_status_histories"."shipment_id" IS '배차 이력도 요청 번호로 함께 조회';

COMMENT ON COLUMN "shipment_status_histories"."shipment_assignment_id" IS 'ASSIGNMENT일 때 필수, SHIPMENT일 때 NULL';

COMMENT ON COLUMN "shipment_status_histories"."from_status" IS 'NULL = 처음 생성';

COMMENT ON COLUMN "shipment_status_histories"."changed_by_type" IS 'USER(사람) / SYSTEM(스케줄러 · 자동 처리)';

COMMENT ON COLUMN "shipment_status_histories"."changed_by_user_id" IS 'USER일 때 필수, SYSTEM일 때 NULL';

COMMENT ON COLUMN "shipment_status_histories"."reason" IS '취소 · 거절 사유 등';

COMMENT ON COLUMN "settlements"."shipment_assignment_id" IS '배차 1건 = 정산 1건';

COMMENT ON COLUMN "settlements"."payee_company_id" IS '지급받는 사업체 (운송사 · 기사 개인사업체). NULL = 기사 개인에게 지급';

COMMENT ON COLUMN "settlements"."fare_amount" IS '이 트럭의 운임 (화주가 내는 금액)';

COMMENT ON COLUMN "settlements"."commission_rate" IS '플랫폼 수수료율 (예: 0.0500 = 5%). 정산 당시 값을 저장';

COMMENT ON COLUMN "settlements"."commission_amount" IS '플랫폼 수수료';

COMMENT ON COLUMN "settlements"."driver_payout_amount" IS '기사 지급액';

COMMENT ON COLUMN "settlements"."status" IS 'PENDING(정산 대기) / CONFIRMED(금액 확정) / PAID(지급 완료) / ON_HOLD(분쟁 보류) / CANCELLED';

COMMENT ON COLUMN "notifications"."user_id" IS '받는 사람';

COMMENT ON COLUMN "notifications"."type" IS 'APPLICATION_RECEIVED / APPLICATION_SELECTED / APPLICATION_REJECTED / ASSIGNMENT_CANCELLED / SHIPMENT_STATUS_CHANGED / RECURRING_OFFER / VERIFICATION_RESULT / LICENSE_EXPIRING / SETTLEMENT_PAID / NOTICE';

COMMENT ON COLUMN "notifications"."shipment_id" IS '관련 요청 (없으면 NULL)';

COMMENT ON COLUMN "notifications"."read_at" IS 'NULL = 안 읽음';

COMMENT ON COLUMN "ratings"."direction" IS 'SHIPPER_TO_DRIVER / DRIVER_TO_SHIPPER';

COMMENT ON COLUMN "ratings"."rater_user_id" IS '평가한 사람';

COMMENT ON COLUMN "ratings"."rated_user_id" IS '평가받은 사람';

COMMENT ON COLUMN "ratings"."score" IS '1 ~ 5';

COMMENT ON COLUMN "user_blocks"."blocker_user_id" IS '차단한 사람';

COMMENT ON COLUMN "user_blocks"."blocked_user_id" IS '차단당한 사람';

COMMENT ON COLUMN "user_blocks"."released_at" IS 'NULL = 차단 중';

ALTER TABLE "drivers" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "drivers" ADD FOREIGN KEY ("independent_business_company_id") REFERENCES "companies" ("company_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "drivers" ADD FOREIGN KEY ("verified_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "companies" ADD FOREIGN KEY ("verified_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "company_members" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "company_members" ADD FOREIGN KEY ("company_id") REFERENCES "companies" ("company_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "company_members" ADD FOREIGN KEY ("approved_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "company_member_roles" ADD FOREIGN KEY ("company_member_id") REFERENCES "company_members" ("company_member_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "driver_applications" ADD FOREIGN KEY ("driver_id") REFERENCES "drivers" ("driver_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "driver_applications" ADD FOREIGN KEY ("independent_business_company_id") REFERENCES "companies" ("company_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "driver_applications" ADD FOREIGN KEY ("company_member_id") REFERENCES "company_members" ("company_member_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "driver_applications" ADD FOREIGN KEY ("vehicle_id") REFERENCES "vehicles" ("vehicle_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "driver_applications" ADD FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicles" ADD FOREIGN KEY ("owner_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicles" ADD FOREIGN KEY ("owner_company_id") REFERENCES "companies" ("company_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicles" ADD FOREIGN KEY ("verified_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_assignments" ADD FOREIGN KEY ("vehicle_id") REFERENCES "vehicles" ("vehicle_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_assignments" ADD FOREIGN KEY ("driver_id") REFERENCES "drivers" ("driver_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_assignments" ADD FOREIGN KEY ("company_member_id") REFERENCES "company_members" ("company_member_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_inspections" ADD FOREIGN KEY ("vehicle_id") REFERENCES "vehicles" ("vehicle_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "verification_documents" ADD FOREIGN KEY ("driver_id") REFERENCES "drivers" ("driver_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "verification_documents" ADD FOREIGN KEY ("vehicle_id") REFERENCES "vehicles" ("vehicle_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "verification_documents" ADD FOREIGN KEY ("company_id") REFERENCES "companies" ("company_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "verification_documents" ADD FOREIGN KEY ("application_id") REFERENCES "driver_applications" ("application_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "verification_documents" ADD FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "verification_documents" ADD FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipments" ADD FOREIGN KEY ("sender_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipments" ADD FOREIGN KEY ("sender_company_id") REFERENCES "companies" ("company_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipments" ADD FOREIGN KEY ("created_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_applications" ADD FOREIGN KEY ("shipment_id") REFERENCES "shipments" ("shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_applications" ADD FOREIGN KEY ("driver_id") REFERENCES "drivers" ("driver_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_applications" ADD FOREIGN KEY ("vehicle_id") REFERENCES "vehicles" ("vehicle_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_applications" ADD FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_assignments" ADD FOREIGN KEY ("shipment_id") REFERENCES "shipments" ("shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_assignments" ADD FOREIGN KEY ("driver_id") REFERENCES "drivers" ("driver_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_assignments" ADD FOREIGN KEY ("vehicle_id") REFERENCES "vehicles" ("vehicle_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_assignments" ADD FOREIGN KEY ("shipment_application_id", "shipment_id", "driver_id", "vehicle_id") REFERENCES "shipment_applications" ("shipment_application_id", "shipment_id", "driver_id", "vehicle_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_assignments" ADD FOREIGN KEY ("carrier_company_id") REFERENCES "companies" ("company_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_assignments" ADD FOREIGN KEY ("company_member_id") REFERENCES "company_members" ("company_member_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_assignments" ADD FOREIGN KEY ("assigned_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipments" ADD FOREIGN KEY ("pickup_location_id") REFERENCES "saved_locations" ("location_id") ON DELETE SET NULL DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipments" ADD FOREIGN KEY ("delivery_location_id") REFERENCES "saved_locations" ("location_id") ON DELETE SET NULL DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "saved_locations" ADD FOREIGN KEY ("owner_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "saved_locations" ADD FOREIGN KEY ("owner_company_id") REFERENCES "companies" ("company_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "recurring_shipments" ADD FOREIGN KEY ("created_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "recurring_shipments" ADD FOREIGN KEY ("template_shipment_id") REFERENCES "shipments" ("shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "recurring_shipments" ADD FOREIGN KEY ("preferred_driver_id") REFERENCES "drivers" ("driver_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "recurring_shipment_runs" ADD FOREIGN KEY ("recurring_id") REFERENCES "recurring_shipments" ("recurring_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipments" ADD FOREIGN KEY ("recurring_id") REFERENCES "recurring_shipments" ("recurring_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipments" ADD FOREIGN KEY ("recurring_run_id", "recurring_id", "group_id") REFERENCES "recurring_shipment_runs" ("recurring_run_id", "recurring_id", "group_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_stops" ADD FOREIGN KEY ("shipment_id") REFERENCES "shipments" ("shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_cargo_items" ADD FOREIGN KEY ("shipment_id") REFERENCES "shipments" ("shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_cargo_items" ADD FOREIGN KEY ("pickup_stop_id", "shipment_id") REFERENCES "shipment_stops" ("stop_id", "shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_cargo_items" ADD FOREIGN KEY ("delivery_stop_id", "shipment_id") REFERENCES "shipment_stops" ("stop_id", "shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_stop_executions" ADD FOREIGN KEY ("shipment_assignment_id", "shipment_id") REFERENCES "shipment_assignments" ("shipment_assignment_id", "shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_stop_executions" ADD FOREIGN KEY ("stop_id", "shipment_id") REFERENCES "shipment_stops" ("stop_id", "shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_stop_executions" ADD FOREIGN KEY ("recorded_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_cargo_operations" ADD FOREIGN KEY ("stop_execution_id", "shipment_id") REFERENCES "shipment_stop_executions" ("stop_execution_id", "shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_cargo_operations" ADD FOREIGN KEY ("cargo_item_id", "shipment_id") REFERENCES "shipment_cargo_items" ("cargo_item_id", "shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_cargo_operations" ADD FOREIGN KEY ("performed_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "recurring_shipment_offers" ADD FOREIGN KEY ("shipment_id") REFERENCES "shipments" ("shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "recurring_shipment_offers" ADD FOREIGN KEY ("driver_id") REFERENCES "drivers" ("driver_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "recurring_shipment_offers" ADD FOREIGN KEY ("shipment_assignment_id", "shipment_id", "driver_id") REFERENCES "shipment_assignments" ("shipment_assignment_id", "shipment_id", "driver_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "recurring_shipment_offers" ADD FOREIGN KEY ("created_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "recurring_shipment_exceptions" ADD FOREIGN KEY ("recurring_id") REFERENCES "recurring_shipments" ("recurring_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "recurring_shipment_exceptions" ADD FOREIGN KEY ("created_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "recurring_shipment_runs" ADD FOREIGN KEY ("source_exception_id", "recurring_id", "service_date") REFERENCES "recurring_shipment_exceptions" ("exception_id", "recurring_id", "service_date") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_status_histories" ADD FOREIGN KEY ("shipment_id") REFERENCES "shipments" ("shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_status_histories" ADD FOREIGN KEY ("shipment_assignment_id", "shipment_id") REFERENCES "shipment_assignments" ("shipment_assignment_id", "shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "shipment_status_histories" ADD FOREIGN KEY ("changed_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "settlements" ADD FOREIGN KEY ("shipment_assignment_id", "shipment_id", "driver_id") REFERENCES "shipment_assignments" ("shipment_assignment_id", "shipment_id", "driver_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "settlements" ADD FOREIGN KEY ("payee_company_id") REFERENCES "companies" ("company_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "notifications" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "notifications" ADD FOREIGN KEY ("shipment_id") REFERENCES "shipments" ("shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "ratings" ADD FOREIGN KEY ("shipment_assignment_id", "shipment_id") REFERENCES "shipment_assignments" ("shipment_assignment_id", "shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "ratings" ADD FOREIGN KEY ("rater_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "ratings" ADD FOREIGN KEY ("rated_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_blocks" ADD FOREIGN KEY ("blocker_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_blocks" ADD FOREIGN KEY ("blocked_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;


-- =====================================================================
-- 부분 UNIQUE 인덱스 14개 (DBML 주석에서 옮김, docs/DB/ver18설명.md 10번)
-- =====================================================================
CREATE UNIQUE INDEX ux_company_member_active ON company_members (user_id, company_id) WHERE status IN ('PENDING', 'ACTIVE');
CREATE UNIQUE INDEX ux_driver_one_pending_application ON driver_applications (driver_id) WHERE status = 'PENDING';
CREATE UNIQUE INDEX ux_driver_one_approved_initial ON driver_applications (driver_id) WHERE status = 'APPROVED' AND application_kind = 'INITIAL';
CREATE UNIQUE INDEX ux_application_one_active ON shipment_applications (shipment_id, driver_id) WHERE status IN ('PENDING', 'SELECTED');
CREATE UNIQUE INDEX ux_shipment_driver_slot ON shipment_assignments (shipment_id, driver_id) WHERE status NOT IN ('REJECTED', 'CANCELLED');
CREATE UNIQUE INDEX ux_shipment_vehicle_slot ON shipment_assignments (shipment_id, vehicle_id) WHERE status NOT IN ('REJECTED', 'CANCELLED');
CREATE UNIQUE INDEX ux_assignment_one_active_per_shipment ON shipment_assignments (shipment_id) WHERE status NOT IN ('REJECTED', 'CANCELLED');
CREATE UNIQUE INDEX ux_vehicle_one_active_assignment ON vehicle_assignments (vehicle_id) WHERE ended_at IS NULL;
CREATE UNIQUE INDEX ux_assignment_pickup_execution ON shipment_stop_executions (shipment_assignment_id) WHERE visit_role = 'PICKUP';
CREATE UNIQUE INDEX ux_assignment_delivery_execution ON shipment_stop_executions (shipment_assignment_id) WHERE visit_role = 'DELIVERY';
CREATE UNIQUE INDEX ux_assignment_stop_execution ON shipment_stop_executions (shipment_assignment_id, stop_id) WHERE visit_role = 'STOP';
CREATE UNIQUE INDEX ux_recurring_pending_offer ON recurring_shipment_offers (shipment_id) WHERE status = 'PENDING';
CREATE UNIQUE INDEX ux_user_block_active ON user_blocks (blocker_user_id, blocked_user_id) WHERE released_at IS NULL;

COMMENT ON COLUMN "shipment_cargo_items"."returns_to_origin" IS 'true이면 출발지 복귀 시 하차. 상차 경유지 ID가 NULL이면 최종 납품지에서 상차한다.';

CREATE UNIQUE INDEX ux_assignment_return_execution ON shipment_stop_executions (shipment_assignment_id) WHERE visit_role = 'RETURN';


-- ===== 최신 신고·제재 구조 (기존 ver18 파일에 통합) =====
CREATE TABLE public."reports" (
  "report_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "reporter_user_id" bigint NOT NULL,
  "reported_user_id" bigint NOT NULL,
  "shipment_id" bigint NOT NULL,
  "shipment_assignment_id" bigint NOT NULL,
  "reason_code" varchar(30) NOT NULL,
  "description" text NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'RECEIVED',
  "admin_memo" text,
  "handled_by_user_id" bigint,
  "handled_at" timestamp,
  "created_at" timestamp NOT NULL,
  CONSTRAINT "chk_report_reason" CHECK (reason_code IN ('NO_SHOW', 'LATE', 'CARGO_DAMAGE', 'WRONG_INFO', 'PAYMENT', 'ABUSE', 'OTHER')),
  CONSTRAINT "chk_report_status" CHECK (status IN ('RECEIVED', 'IN_REVIEW', 'ACTION_TAKEN', 'DISMISSED')),
  CONSTRAINT "chk_report_not_self" CHECK (reporter_user_id <> reported_user_id),
  CONSTRAINT "chk_report_description" CHECK (length(trim(description)) >= 10),
  CONSTRAINT "chk_report_handled" CHECK ((status IN ('ACTION_TAKEN', 'DISMISSED')) = (handled_at IS NOT NULL AND handled_by_user_id IS NOT NULL))
);

CREATE UNIQUE INDEX "ux_report_once" ON public."reports" ("reporter_user_id", "shipment_assignment_id");
CREATE INDEX ON public."reports" ("status", "created_at");
CREATE INDEX ON public."reports" ("reported_user_id", "created_at");

ALTER TABLE public."reports" ADD FOREIGN KEY ("reporter_user_id") REFERENCES public."users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE public."reports" ADD FOREIGN KEY ("reported_user_id") REFERENCES public."users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE public."reports" ADD FOREIGN KEY ("handled_by_user_id") REFERENCES public."users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE public."reports" ADD FOREIGN KEY ("shipment_assignment_id", "shipment_id") REFERENCES public."shipment_assignments" ("shipment_assignment_id", "shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

CREATE TABLE public."user_sanctions" (
  "sanction_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "user_id" bigint NOT NULL,
  "report_id" bigint,
  "sanction_type" varchar(20) NOT NULL,
  "reason" text NOT NULL,
  "starts_at" timestamp NOT NULL,
  "ends_at" timestamp,
  "created_by_user_id" bigint NOT NULL,
  "created_at" timestamp NOT NULL,
  "revoked_at" timestamp,
  "revoked_by_user_id" bigint,
  "revoke_reason" text,
  "appeal_text" text,
  "appealed_at" timestamp,
  "appeal_reply" text,
  "appeal_replied_at" timestamp,
  CONSTRAINT "chk_sanction_type" CHECK (sanction_type IN ('WARNING', 'SUSPENSION', 'BAN')),
  CONSTRAINT "chk_sanction_period_required" CHECK ((sanction_type = 'SUSPENSION') = (ends_at IS NOT NULL)),
  CONSTRAINT "chk_sanction_period" CHECK (ends_at IS NULL OR ends_at > starts_at),
  CONSTRAINT "chk_sanction_revoke" CHECK ((revoked_at IS NULL) = (revoked_by_user_id IS NULL)),
  CONSTRAINT "chk_sanction_appeal" CHECK ((appeal_text IS NULL) = (appealed_at IS NULL)),
  CONSTRAINT "chk_sanction_appeal_reply" CHECK (appeal_replied_at IS NULL OR appealed_at IS NOT NULL)
);

CREATE INDEX ON public."user_sanctions" ("user_id", "sanction_type", "ends_at");

ALTER TABLE public."user_sanctions" ADD FOREIGN KEY ("user_id") REFERENCES public."users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE public."user_sanctions" ADD FOREIGN KEY ("report_id") REFERENCES public."reports" ("report_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE public."user_sanctions" ADD FOREIGN KEY ("created_by_user_id") REFERENCES public."users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE public."user_sanctions" ADD FOREIGN KEY ("revoked_by_user_id") REFERENCES public."users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

CREATE UNIQUE INDEX ux_sanction_active_ban ON public.user_sanctions (user_id) WHERE sanction_type = 'BAN' AND revoked_at IS NULL;

-- 기존 ver19 파일의 RLS 설정 유지. 참고용 첨부만으로 실제 DB 정책을 확인할 수는 없습니다.
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sanctions ENABLE ROW LEVEL SECURITY;
