# 화물 플랫폼 DB 설계 (ver08) 설명서

> 설계 파일: [`화물_ver08.sql`](화물_ver08.sql) · 지금 코드에 적용하는 계획: [`../VERIFICATION_ROADMAP.md`](../VERIFICATION_ROADMAP.md)
> 이 문서는 "테이블이 왜 이렇게 생겼는지" 를 설명합니다. SQL 과 다르면 **SQL 이 정답**입니다.

---

## 1. 먼저 알아둘 용어

| 용어 | 뜻 |
|---|---|
| **화주** | 짐을 보내는 사람 · 회사 (운송을 요청하는 쪽) |
| **운송사** | 화물차와 기사를 두고 운송을 해주는 회사 |
| **노란 번호판 (영업용)** | 돈을 받고 화물을 나를 수 있는 차. 정부의 **운송사업 허가**가 있어야 받을 수 있음. 용도 기호 `바 · 사 · 아 · 자` |
| **자가용** | 흰 번호판. 돈 받고 운송하면 불법 |
| **사업자등록** | 세무서에 사업자로 등록한 것 (사업자등록번호 10자리). 운송사업 허가와는 다름 |
| **직영 기사** | 운송사의 직원. 회사 차를 운전하고 월급 · 수당을 받음 |
| **지입 기사 (위·수탁)** | 자기 돈으로 차를 사지만 **명의는 운송사**로 등록하고 지입료를 내는 기사. 운송사의 허가로 운행. 법률 용어로 운송사 = 위탁자, 기사 = **수탁 차주** |
| **개인 운송사업자** | 본인이 운송사업 허가를 받아 **본인 명의** 노란 번호판으로 운행 |
| **배차** | 운송 요청 1건에 기사 · 차량을 정해 붙이는 것 |
| **상차 / 하차** | 짐을 싣는 것 / 내리는 것 |

---

## 2. 테이블 한눈에 보기

| 묶음 | 테이블 | 한 줄 설명 |
|---|---|---|
| 회원 | `users` | 로그인 계정. 기사 · 요청자 · 관리자 역할은 `is_driver` · `is_requester` · `is_platform_admin` 플래그 |
| | `drivers` | 기사 추가 정보 (`users` 와 1:1). 면허 · 자격 · 본인 사업체 · 인증 상태 |
| 회사 | `companies` | 사업자 1개 = 1행. 화주인지 운송사인지는 `is_shipper` · `is_carrier` |
| | `company_members` | 누가 어느 회사 소속인지. 기사면 `affiliation_type` (직영 / 지입) |
| | `company_member_roles` | 소속 안에서의 역할 (관리자 · 배차 담당 · 요청 담당 · 기사). 한 사람이 여러 역할 가능 |
| 기사 인증 | `driver_applications` | 기사 인증 **신청서**. 입력값 원문 + 심사 결과 기록 |
| | `verification_documents` | 면허증 · 사업자등록증 등 서류 파일 (3차 앱에서 사용) |
| 차량 | `vehicles` | 차 1대 = 1행. **법적 명의**(개인 / 회사) 기준 |
| | `vehicle_assignments` | 회사 명의 차를 지금 어느 기사가 쓰는지 (배정 이력) |
| | `vehicle_inspections` | 차량 검사 기록 |
| 운송 | `shipments` | 운송 요청 (어디서 → 어디로, 무엇을, 언제) |
| | `shipment_applications` | 기사가 요청에 "제가 할게요" 신청 (견적 금액 포함 가능) |
| | `shipment_assignments` | 실제 배차 (선정된 기사 · 차량 · 진행 상태) |

### 관계 그림
```
users ─1:1─ drivers ──(본인 사업체)──▶ companies
  │            │                          ▲
  │            ├─ driver_applications ────┤ (승인 시 연결)
  │            │                          │
  └── company_members ────────────────────┘ ── company_member_roles
            │
vehicles ──(명의: owner_user_id 또는 owner_company_id)
  │
  └── vehicle_assignments ── drivers, company_members   (회사 명의 차만)

shipments ── shipment_applications ── drivers, vehicles
    └────── shipment_assignments ─── drivers, vehicles, companies(수행 회사)
```

---

## 3. 핵심 설계 결정

### 3-1. 기사 유형은 칸 하나가 아니라 "조합"으로 표현
`driver_type` 같은 칸이 **없습니다.** 기사가 일하는 방식은 두 질문의 조합입니다.
1. 본인 사업체(사업자등록)가 있나? → `drivers.operates_independently`, `independent_business_company_id`
2. 운송사에 어떤 관계로 소속돼 있나? → `company_members.affiliation_type`

| 화면 이름 | `requested_type` | 소속 관계 | 본인 사업체 | 본인 명의 차 | 쓸 수 있는 회사 차 |
|---|---|---|---|---|---|
| 직영 | `COMPANY` | `DIRECT` | ❌ | ❌ | 회사 차 (수탁 차주 없음) |
| 지입 | `HYBRID` | `JIIP` | ✅ | ❌ | 본인이 수탁 차주인 지입 차 |
| 개인 | `INDIVIDUAL` | — | ✅ | ✅ | ❌ |
| 혼합 | `HYBRID` | `DIRECT` | ✅ | ✅ | 회사 차 |
| (불가) | `COMPANY` | `JIIP` | — | — | DB CHECK 로 금지 |

- 이렇게 하면 "직영이면서 개인사업도 함" 같은 경우를 칸을 늘리지 않고 표현할 수 있습니다.
- **주의**: 지입 기사도 사업자등록은 있어서 `operates_independently = true` 입니다. 하지만 본인 운송사업 허가는 없으므로 **본인 명의 차 · 본인 사업체 이름의 배차는 안 됩니다.** "본인 명의로 운행 가능" 은 `operates_independently = true` **이면서** 소속 관계가 `JIIP` 가 아닐 때입니다.

### 3-2. 회사는 사업자번호 하나에 한 행
- `companies.business_number` 는 UNIQUE. 같은 회사가 화주이면서 운송사일 수 있으므로 종류는 `is_shipper` · `is_carrier` 플래그로 둡니다.
- 기사 본인 사업체(개인사업자)도 `companies` 의 한 행입니다.
- 한 기능이 만든 회사 행을 다른 기능이 재사용할 수 있습니다 (예: 기사 인증이 만든 운송사 행에 나중에 화주 담당자가 연결). 이때 **인증 상태(`verification_status`)는 재사용하는 쪽이 바꾸지 않습니다.** 바꾸면 그 회사가 자기 인증 없이 승인된 것처럼 됩니다.
- 반대로 **인증 전(`NOT_APPROVED`) 회사 행은 사업자번호를 점유하지 않는 것**으로 다룹니다 (서버 규칙). 누가 남의 번호로 잘못 가입해 두어도 진짜 회사가 같은 행에 가입해 인증을 통과하면 그 행을 가져가고, 인증 못 한 담당자 소속은 `LEFT` 가 됩니다. 차량도 같은 원칙입니다 (미승인 차는 검증을 통과한 기사가 인수).

### 3-3. "신청서" 와 "승인된 값" 을 분리
- `driver_applications` = 기사가 **입력한 값과 심사 결과**의 기록. 거절돼도 남습니다 (`business_number_input` 등 원문 보관).
- `drivers` · `companies` · `company_members` = **승인된 값만**.
- 그래서 "어떤 번호가 인증된 번호인가" 가 헷갈리지 않고, 거절된 사람이 다시 들어오면 마지막 입력값을 미리 채워줄 수 있습니다.
- 신청서의 연결 칸(`independent_business_company_id`, `company_member_id`)은 **심사 중 · 승인** 일 때만 필수입니다. 임시저장 · 거절 · 철회 행은 연결 없이 저장됩니다.

### 3-4. 차량은 법적 명의 기준 + 배정
| 차 | `owner_type` | 기사와의 연결 |
|---|---|---|
| 본인 명의 노란 번호판 (개인 · 혼합) | `USER` (`owner_user_id`) | 소유자 = 기사 |
| 운송사 명의 회사 차 (직영 · 혼합) | `COMPANY` (`owner_company_id`) | `vehicle_assignments` |
| 운송사 명의 지입 차 (지입) | `COMPANY` (`owner_company_id`) | `vehicle_assignments` (수탁 차주 본인에게) |

- 지입 차는 실제로 기사 돈으로 샀지만 명의가 운송사라서 `COMPANY` 입니다.
- `vehicle_assignments` 는 기간(`assigned_at` ~ `ended_at`)을 가진 이력입니다. **지금 배정(`ended_at IS NULL`)은 차 1대당 1개**입니다.
- 회사 명의 차 배정에는 "어느 소속으로 쓰는지" (`company_member_id`)를 반드시 적습니다.

### 3-5. 인증 상태는 3개, 심사자가 비어 있으면 "시스템"
- `drivers` · `companies` · `vehicles` 의 `verification_status` = `NOT_APPROVED` / `APPROVED` / `SUSPENDED`.
- 거절은 상태가 아니라 **사유**로 남깁니다 (기사 → `driver_applications.rejection_reason`, 회사 → `companies.verification_rejection_reason`). 회사가 승인되면 사유를 비웁니다 (CHECK 로 강제).
- `reviewed_by_user_id` · `approved_by_user_id` · `verified_by_user_id` 가 `NULL` = **시스템 자동 심사**. 관리자 심사가 생기면 같은 칸에 관리자 ID 가 들어갑니다. 테이블을 바꿀 필요가 없습니다.
- **배차에는 `APPROVED` 인 기사 + `APPROVED` 인 차만** 씁니다. 기사 인증은 사람을, 차량 인증은 차를 확인하므로 둘 다 필요합니다.

### 3-6. 운송은 "요청 → 신청 → 선정 → 배차"
```
shipments(REQUESTED) ──(견적 받기: QUOTING)──▶ 기사들이 shipment_applications 신청
   ──선정──▶ shipment_applications.status = SELECTED
            + shipment_assignments 생성 (PENDING → ACCEPTED → DEPARTED → PICKED_UP → DELIVERED → COMPLETED)
```
배차 상태를 바꿀 때 **같은 트랜잭션에서** 요청 상태도 맞춥니다.

| 배차(`shipment_assignments`) | 요청(`shipments`) |
|---|---|
| `PENDING` · `DEPARTED` | 그대로 |
| `ACCEPTED` | `ASSIGNED` |
| `PICKED_UP` | `PICKED_UP` |
| `DELIVERED` | `DELIVERED` |
| `COMPLETED` | `COMPLETED` |
| 진행 중 배차가 `CANCELLED` · `REJECTED` | `WAITING_DISPATCH` (다른 기사를 다시 찾음) |

- 배차의 운송 수행 회사(`carrier_company_id`): 개인 · 혼합은 본인 사업체 가능, **지입은 소속 운송사만**.

### 3-7. 이력은 지우지 않고 쌓는다 (부분 UNIQUE)
"동시에 하나만" 이 필요한 곳은 전체 UNIQUE 가 아니라 **조건부 UNIQUE(부분 UNIQUE)** 로 막습니다. 끝난 이력은 여러 개 남길 수 있습니다.

| 인덱스 | 막는 것 | 허용하는 것 |
|---|---|---|
| `ux_company_member_active` | 같은 회사에 진행 중 · 활성 소속 2개 | 퇴사(`LEFT`) · 거절 이력 여러 개 → 재입사 가능 |
| `ux_driver_one_pending_application` | 기사당 심사 중 신청 2개 | 거절 · 철회 이력 여러 개 |
| `ux_driver_one_approved_initial` | 기사당 승인된 최초 신청 2개 | 변경 · 갱신 신청(`CHANGE` · `RENEWAL`) |
| `ux_vehicle_one_active_assignment` | 차 1대를 지금 두 기사에게 배정 | 지난 배정 이력 |
| `ux_shipment_application_active` | 같은 요청에 같은 기사가 진행 중 신청 2개 | 철회 후 재신청 |
| `ux_assignment_one_active_per_shipment` | 요청 1건에 진행 중 배차 2개 | 취소 · 거절된 배차 이력 |
| `ux_users_email_lower` | `A@x.com` 과 `a@x.com` 이 다른 계정 | — |

---

## 4. DB 가 지키는 규칙 (CHECK)

| CHECK | 규칙 |
|---|---|
| `chk_driver_business` | 본인 사업체 여부(`operates_independently`)와 연결 칸이 같이 움직임 |
| `chk_driver_application_type` | 심사 중 · 승인 신청서는 유형에 맞는 연결이 있어야 함 (개인 = 본인 사업체만, 회사 = 소속만, 혼합 · 지입 = 둘 다) |
| `chk_driver_application_affiliation` | 개인 신청은 소속 관계 없음, 회사 · 혼합 신청은 제출 시 소속 관계 필수 |
| `chk_driver_application_jiip` | 본인 사업체 없는 지입(`COMPANY` + `JIIP`) 금지 |
| `chk_driver_application_license` | 제출한 신청서는 면허번호 필수 |
| `chk_driver_application_submission` | 임시저장 · 철회가 아니면 제출 시각 필수 |
| `chk_company_verification_reason` | 승인된 회사는 거절 사유가 비어 있음 |
| `chk_vehicle_owner` | `owner_type` 에 맞는 소유자 칸 하나만 채움 |
| `chk_vehicle_tonnage` · `chk_cargo_*` · `chk_*_fare` | 톤수 · 수량 · 무게 · 금액은 양수 (금액은 0 이상) |
| `chk_*_period` · `chk_shipment_schedule` · `chk_shipment_due` | 끝 시각 ≥ 시작 시각, 하차 · 도착 기한 ≥ 상차 |
| `chk_shipment_requester` | 개인 요청은 회사 없음, 회사 요청은 회사 필수 |
| `chk_document_target` | 서류는 기사 · 차량 · 회사 중 정확히 하나에 붙음 |
| 나머지 `chk_*_status` · `chk_*_type` 등 | 상태 · 종류 칸에 정해진 값만 (5장) |

---

## 5. 서버가 지켜야 하는 규칙 (DB 로는 못 막음)

여러 테이블을 함께 봐야 해서 CHECK 로 표현할 수 없는 규칙입니다. **서비스 코드에서 먼저 검사**하고, DB CHECK 와 겹치는 규칙도 서버가 먼저 400 으로 거절합니다 (CHECK 에 걸리면 500 이 됨).

| 규칙 | 이유 |
|---|---|
| 회사 차 배정은 그 운송사 `DIRECT` 소속 기사에게만 | 지입 기사가 회사 차를 가져가지 않게 |
| 지입 차 배정은 **수탁 차주 본인** + `JIIP` 소속에게만 | 다른 기사가 남의 지입 차를 먼저 등록해 가져가지 않게 |
| 본인 명의 차는 개인 · 혼합 기사만 (`operates_independently` + 소속이 `JIIP` 아님) | 지입 기사는 본인 운송사업 허가가 없음 |
| 배차 수행 회사: 지입은 소속 운송사만 | 위와 같음 |
| 같은 면허 · 화물 자격 · 본인 사업자번호를 다른 승인 계정이 쓰면 거절 (운송사 번호는 제외) | 한 사람이 여러 계정으로 인증받지 않게. 운송사에는 기사가 여러 명 |
| 재사용하는 회사 행의 종류 · 인증 상태는 바꾸지 않음 | 3-2 |
| 인증 전 회사 행 · 미승인 차는 번호를 점유하지 않음 (인증 통과한 사람이 가져감) | 잘못 · 먼저 등록한 사람 때문에 진짜 주인이 막히지 않게 (3-2) |
| 배차 상태를 바꿀 때 요청 상태도 같은 트랜잭션에서 | 3-6 표 |
| `users.is_driver` 는 `drivers` 행을 만들 때 같은 트랜잭션에서 `true` | 역할과 기사 정보가 어긋나지 않게 |
| 이메일은 소문자로 저장 | `lower(email)` UNIQUE 와 맞추기 |

---

## 6. 상태 · 종류 값

| 칸 | 값 |
|---|---|
| `users.status` | `ACTIVE` / `SUSPENDED` / `WITHDRAWN` |
| `*.verification_status` (drivers · companies · vehicles) | `NOT_APPROVED` / `APPROVED` / `SUSPENDED` |
| `companies.business_type` | `SOLE_PROPRIETOR`(개인사업자) / `CORPORATION`(법인) |
| `companies.status` | `ACTIVE` / `SUSPENDED` / `CLOSED` (영업 상태, 인증과 별개) |
| `company_members.status` | `PENDING` / `ACTIVE` / `REJECTED` / `LEFT` |
| `company_members.affiliation_type` | `DIRECT`(직영) / `JIIP`(지입) / NULL(기사 아닌 담당자) |
| `company_member_roles.role` | `ADMIN` / `DISPATCHER` / `REQUESTER` / `DRIVER` |
| `driver_applications.application_kind` | `INITIAL`(최초) / `CHANGE`(변경) / `RENEWAL`(갱신) |
| `driver_applications.requested_type` | `INDIVIDUAL` / `COMPANY` / `HYBRID` |
| `driver_applications.status` | `DRAFT` / `PENDING` / `APPROVED` / `REJECTED` / `WITHDRAWN` |
| `vehicles.owner_type` | `USER` / `COMPANY` |
| `vehicles.vehicle_type` | `CARGO`(카고) / `BOX`(탑차) / `WING_BODY`(윙바디) / `REFRIGERATED`(냉장) / `FREEZER`(냉동) |
| `vehicles.status` | `AVAILABLE` / `MAINTENANCE` / `INACTIVE` |
| `vehicle_inspections.result` | `PASS` / `FAIL` / `PENDING` |
| `verification_documents.status` | `PENDING` / `APPROVED` / `REJECTED` |
| `shipments.request_type` | `PERSONAL` / `COMPANY` |
| `shipments.request_channel` | `WEB` / `PHONE` / `OTHER` |
| `shipments.status` | `REQUESTED` / `QUOTING` / `WAITING_DISPATCH` / `ASSIGNED` / `PICKED_UP` / `DELIVERED` / `COMPLETED` / `CANCELLED` |
| `shipment_applications.status` | `PENDING` / `SELECTED` / `REJECTED` / `WITHDRAWN` |
| `shipment_assignments.status` | `PENDING` / `ACCEPTED` / `DEPARTED` / `PICKED_UP` / `DELIVERED` / `REJECTED` / `CANCELLED` / `COMPLETED` |

---

## 7. 적용할 때 주의

- 지금 백엔드는 `ddl-auto=update` 라 **엔티티가 테이블을 만듭니다.** 이 SQL 을 통째로 실행하지 말고, 엔티티를 이 설계에 맞춘 뒤 **JPA 가 못 만드는 것(부분 UNIQUE · CHECK · 칸 삭제)만** 직접 실행합니다. 단계별 목록은 로드맵 4-3.
- 부분 UNIQUE · CHECK 는 **DB 마다 한 번씩** 직접 실행해야 합니다 (개인 DB, 공용 DB 각각).
- Hibernate 는 enum 칸에 "그때 있던 값만 허용" CHECK 를 자동으로 붙이고, 값을 추가해도 고치지 않습니다. enum 값을 바꿀 때마다 그 CHECK 를 지우고 다시 만듭니다 (로드맵 4-3 (0)).
- 부분 UNIQUE 가 걸린 이력 테이블(`vehicle_assignments` 등)에서 "옛 행 끝내기(UPDATE) → 새 행 넣기(INSERT)" 를 한 트랜잭션에서 할 때는 **사이에 `flush()`** 를 합니다. JPA 는 `IDENTITY` INSERT 를 바로 실행하고 UPDATE 는 나중에 실행해서, 순서가 뒤집혀 부분 UNIQUE 에 걸립니다.
- UNIQUE 위반(SQLState `23505`)만 "동시 처리 → 409" 로 바꾸고, CHECK · NOT NULL · 외래키 위반은 코드 버그이므로 500 + 로그로 둡니다.
- PostgreSQL 은 외래키 인덱스를 자동으로 만들지 않으므로, 조회에 쓰는 외래키에는 인덱스를 따로 둡니다 (SQL 의 `ix_*`).
- 아직 PostgreSQL 에서 이 파일 전체를 실제로 실행해 보지 않았습니다. 빈 DB 에 한 번 실행해서 문법을 확인하는 것을 권장합니다.
