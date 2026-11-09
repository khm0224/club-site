-- =====================================================================
-- 화물 운송 플랫폼 1차 스키마 (PostgreSQL)  -  DB.md / erd.dbml 기준
--
-- ※ 백엔드는 ddl-auto=update 라서 서버를 켜면 JPA 가 이 테이블들을 자동으로 만듭니다.
--    이 파일은 (1) 구조를 한눈에 보는 문서 (2) 새 DB를 직접 만들 때 쓰는 스크립트 입니다.
--    엔티티를 바꾸면 erd.dbml, DB.md, 이 파일을 같이 고쳐 주세요.
-- =====================================================================

-- ---------- 회원 ----------
CREATE TABLE IF NOT EXISTS users (
    user_id        BIGSERIAL    PRIMARY KEY,
    email          VARCHAR(255) NOT NULL UNIQUE,      -- 로그인 아이디
    password_hash  VARCHAR(255) NOT NULL,             -- BCrypt
    name           VARCHAR(100) NOT NULL,
    phone          VARCHAR(20),
    user_type      VARCHAR(20)  NOT NULL,             -- COMPANY / DRIVER / ADMIN
    status         VARCHAR(20)  NOT NULL,             -- ACTIVE / WITHDRAWN
    created_at     TIMESTAMP    NOT NULL,
    updated_at     TIMESTAMP
);

CREATE TABLE IF NOT EXISTS drivers (
    driver_id             BIGSERIAL    PRIMARY KEY,
    user_id               BIGINT       NOT NULL UNIQUE REFERENCES users(user_id),
    driver_type           VARCHAR(20)  NOT NULL,      -- DIRECT / JIIP / HYBRID
    main_location         VARCHAR(100),
    license_number        VARCHAR(50),
    license_expiry_date   DATE,
    is_drivable           BOOLEAN      NOT NULL,      -- false 면 요청 수락 불가
    preferred_start_time  TIME,
    preferred_end_time    TIME,
    profile_image_path    VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS companies (
    company_id           BIGSERIAL    PRIMARY KEY,
    company_name         VARCHAR(150) NOT NULL,
    business_number      VARCHAR(20)  NOT NULL UNIQUE,
    representative_name  VARCHAR(100),
    phone                VARCHAR(20),
    address              VARCHAR(255),
    company_type         VARCHAR(20)  NOT NULL,       -- SHIPPER / CARRIER
    status               VARCHAR(20)  NOT NULL,       -- ACTIVE / CLOSED
    created_at           TIMESTAMP
);

CREATE TABLE IF NOT EXISTS company_members (
    company_member_id  BIGSERIAL   PRIMARY KEY,
    user_id            BIGINT      NOT NULL REFERENCES users(user_id),
    company_id         BIGINT      NOT NULL REFERENCES companies(company_id),
    member_role        VARCHAR(20) NOT NULL,          -- OWNER / MANAGER
    status             VARCHAR(20) NOT NULL,          -- ACTIVE / LEFT
    joined_at          TIMESTAMP,
    left_at            TIMESTAMP,
    UNIQUE (user_id, company_id)
);

-- ---------- 차량 ----------
CREATE TABLE IF NOT EXISTS vehicles (
    vehicle_id        BIGSERIAL     PRIMARY KEY,
    owner_type        VARCHAR(20)   NOT NULL,         -- USER / COMPANY (1차는 USER)
    owner_user_id     BIGINT        REFERENCES users(user_id),
    owner_company_id  BIGINT        REFERENCES companies(company_id),
    plate_number      VARCHAR(20)   NOT NULL UNIQUE,
    vehicle_type      VARCHAR(30)   NOT NULL,         -- CARGO / WING / REFRIGERATED
    tonnage           NUMERIC(5,2)  NOT NULL,
    status            VARCHAR(20)   NOT NULL,         -- AVAILABLE / MAINTENANCE / RETIRED
    created_at        TIMESTAMP     NOT NULL
);

-- ---------- 운송 ----------
CREATE TABLE IF NOT EXISTS shipments (
    shipment_id            BIGSERIAL      PRIMARY KEY,
    sender_user_id         BIGINT         NOT NULL REFERENCES users(user_id),
    sender_company_id      BIGINT         REFERENCES companies(company_id),
    pickup_address         VARCHAR(255)   NOT NULL,   -- 상차지
    delivery_address       VARCHAR(255)   NOT NULL,   -- 하차지
    receiver_name          VARCHAR(100),
    receiver_phone         VARCHAR(20),
    cargo_type             VARCHAR(100)   NOT NULL,
    cargo_weight           NUMERIC(10,2),             -- kg
    required_vehicle_type  VARCHAR(30),
    required_tonnage       NUMERIC(5,2),
    distance_km            NUMERIC(8,1),
    estimated_fee          INTEGER        NOT NULL,   -- 서버 계산
    pickup_at              TIMESTAMP,
    delivery_due_at        TIMESTAMP,
    memo                   VARCHAR(500),
    status                 VARCHAR(20)    NOT NULL,   -- REQUESTED / ASSIGNED / IN_TRANSIT / COMPLETED / CANCELED
    requested_at           TIMESTAMP      NOT NULL,
    updated_at             TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_shipments_status ON shipments (status);

CREATE TABLE IF NOT EXISTS dispatches (
    dispatch_id   BIGSERIAL   PRIMARY KEY,
    shipment_id   BIGINT      NOT NULL REFERENCES shipments(shipment_id),  -- unique 아님 (취소 후 재배차)
    driver_id     BIGINT      NOT NULL REFERENCES drivers(driver_id),
    vehicle_id    BIGINT      REFERENCES vehicles(vehicle_id),
    status        VARCHAR(20) NOT NULL,              -- ASSIGNED / DEPARTED / PICKED_UP / COMPLETED / CANCELED
    accepted_at   TIMESTAMP   NOT NULL,
    departed_at   TIMESTAMP,                         -- 출발
    picked_up_at  TIMESTAMP,                         -- 상차
    completed_at  TIMESTAMP,                         -- 하차 · 완료
    canceled_at   TIMESTAMP
);
