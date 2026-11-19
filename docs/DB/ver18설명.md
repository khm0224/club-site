# ver18 테이블 설명

> **기준**: [화물_ver18.dbml](../../db/화물_ver18.dbml) · [수정_단순.md](../기획/수정_단순.md) · [2차_내용.md](../기획/2차_내용.md) (2026-11-19 현재 구조 동기화)
> **읽는 사람**: 2차를 만드는 조원. 테이블마다 **무엇을 저장하는지 · 언제 행이 생기는지 · DB가 막는 규칙 · 칸 목록 · 연결**을 적었습니다.
> **칸 목록(타입 · 필수 · 기본값 · FK)은 ver18에서 그대로 뽑았습니다.** ver18을 고치면 이 문서도 같이 고칩니다.
> **DB가 직접 막는 규칙(CHECK · UNIQUE · NOT NULL · FK)만 적었습니다.** 서버가 막는 규칙(다른 테이블과 비교, "지금"과 비교, 권한 등)은 [수정_단순.md](../기획/수정_단순.md) · [2차_내용.md](../기획/2차_내용.md)에 있습니다.

> 자동 증가 키는 `GENERATED ALWAYS AS IDENTITY`입니다. 참고용 덤프에서 생략된 제약·타입 정보의 처리 범위는 [DB 안내](../../db/README.md)를 봅니다.

---

## 목차

- [0. 전체 구조](#0-전체-구조)
- 1. 회원 · 회사: [users](#users) · [companies](#companies) · [company_members](#company_members) · [company_member_roles](#company_member_roles)
- 2. 기사 · 인증: [drivers](#drivers) · [driver_applications](#driver_applications) · [verification_documents](#verification_documents)
- 3. 차량: [vehicles](#vehicles) · [vehicle_assignments](#vehicle_assignments) · [vehicle_inspections](#vehicle_inspections)
- 4. 주소록: [saved_locations](#saved_locations)
- 5. 운송 요청 (계획): [shipments](#shipments) · [shipment_stops](#shipment_stops) · [shipment_cargo_items](#shipment_cargo_items)
- 6. 지원 · 배차: [shipment_applications](#shipment_applications) · [shipment_assignments](#shipment_assignments)
- 7. 운행 기록 (실행): [shipment_stop_executions](#shipment_stop_executions) · [shipment_cargo_operations](#shipment_cargo_operations)
- 8. 정기 배송: [recurring_shipments](#recurring_shipments) · [recurring_shipment_runs](#recurring_shipment_runs) · [recurring_shipment_exceptions](#recurring_shipment_exceptions) · [recurring_shipment_offers](#recurring_shipment_offers)
- 9. 이력 · 정산 · 알림 · 평가: [shipment_status_histories](#shipment_status_histories) · [settlements](#settlements) · [notifications](#notifications) · [ratings](#ratings) · [user_blocks](#user_blocks)
- 10. [부분 UNIQUE 인덱스 모음](#부분-unique-인덱스-모음)

---

## 0. 전체 구조

- 테이블 **29개**, CHECK **153개**, 외래키 **87개**, 부분 UNIQUE 인덱스 **15개** (DBML 주석 → SQL에 따로 붙임)

```
회원 · 회사                      기사 · 차량
  users ─┬─ company_members ─ company_member_roles     drivers ─ driver_applications
         │        └─ companies                          vehicles ─ vehicle_assignments ─ drivers
         └─ drivers (회원 1명당 1행)

운송 요청 (계획)                         지원 · 배차
  shipments ─┬─ shipment_stops (경유지 ≤ 2)    shipment_applications ─▶ shipment_assignments
             ├─ shipment_cargo_items           (지원 → 선정 → 배차, 지원서 · 배차는 같은 기사 · 차량)
             └─ saved_locations (주소록에서 복사)

운행 기록 (실행, 배차별)                  정기 배송
  shipment_assignments ─ shipment_stop_executions ─ shipment_cargo_operations
                                          recurring_shipments ─ runs (날짜별) ─▶ shipments
                                                              ├ exceptions (날짜 예외)
                                                              └ offers (우선 기사) ─▶ shipment_assignments

이력 · 정산 · 알림 · 평가
  shipment_status_histories (요청 · 배차 상태 변경)   settlements (배차 1건 = 1건)
  notifications (회원별)   ratings (배차별 양방향)   user_blocks (회원 ↔ 회원)
```

### 0-1. 설계 원칙

| 원칙 | 뜻 |
|---|---|
| 정해진 값만 | 상태 · 종류 칸은 CHECK로 목록 밖 값 거절. 서버가 먼저 검사하고 DB는 마지막 방어선 |
| 호환용 NULL 없음 | 신규 DB 생성용이라 "기존 데이터 때문에 NULL 허용"이 없음. NULL은 **뜻이 있을 때만** (예: 차종 NULL = 무관) |
| 상태 ⇔ 시각 | 상태와 그 시각은 같이 움직임 (예: `WITHDRAWN` ⇔ `withdrawn_at`, `PAID` ⇔ `paid_at`) |
| 취소 · 거절은 사유 | 취소 · 거절 · 보류 상태는 사유 칸 필수 |
| 복사 저장 | 요청에는 주소록 · 정기 규칙 값을 **복사**해서 저장. 원본을 고치거나 지워도 지난 요청은 그대로 |
| 이력 보존 | 고쳐 쓰지 않고 새 행 추가 (지원서 재지원, 재배차, 실행 기록, 상태 이력) |
| 계획 / 실행 분리 | 요청 · 경유지 · 화물 항목 = 계획, 지점 실행 · 화물 작업 = 배차별 실제 기록 |
| 같은 요청 보장 | 복합 FK `(…, shipment_id)`로 경유지 · 배차 · 항목이 **같은 요청 것인지** DB가 확인 |
| 이름 규칙 | CHECK = `chk_…`, UNIQUE 인덱스 = `ux_…`. 서버 로그에 이 이름이 찍히면 서버 검사가 빠진 것 |

### 0-2. 칸 표 읽는 법

- **필수**: ✓ = NOT NULL. 빈칸 = NULL 허용 (그 NULL의 뜻은 설명 칸에)
- **기본값**: 값을 안 넣으면 들어가는 값. "기본값 없음"이라고 적힌 칸은 일부러 기본값을 두지 않은 것 (사용자가 꼭 고르게)
- **설명**: ver18 메모 + 이 문서에서 보충한 설명 + FK 대상 (`→ 테이블.칸`)

---

## 1. 회원 · 회사

### users

**회원** — 로그인하는 모든 사람 (화주 · 회사 담당자 · 기사 · 관리자). 역할은 플래그로 여러 개 가질 수 있음

- **행이 생길 때**: 가입할 때 1행. 탈퇴해도 지우지 않고 개인정보만 지움
- **관련**: 수정_단순 4-1 S4 · S5 · S6, 4-3 / 2차 P1

**DB가 막는 규칙**

- 이메일은 대소문자를 무시하고 1개만 (`ux_users_email_lower`)
- 약관 · 개인정보 동의 시각과 **문구 버전 4칸 필수**, 버전은 빈 값 불가 (`chk_users_agreement_version`)
- `phone_verified_at`은 전화번호가 있을 때만 (`chk_users_phone_verified`)
- `token_version` 0 이상 (`chk_users_token_version`)
- `WITHDRAWN` ⇔ `withdrawn_at` 있음 (`chk_users_withdrawn_at`)
- 탈퇴 상태면 `email = withdrawn-{user_id}@deleted.invalid`, `name = 탈퇴한 회원`, 전화번호 · 인증 시각 NULL이어야 저장됨 (`chk_users_withdrawn_anonymized`)

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `user_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `email` | varchar(255) | ✓ |  | 로그인 이메일. 대소문자 무시 UNIQUE |
| `password_hash` | varchar(255) | ✓ |  | 비밀번호 해시 (원문 저장 안 함) |
| `name` | varchar(100) | ✓ |  | 이름 |
| `phone` | varchar(20) |  |  | 휴대폰 번호 |
| `phone_verified_at` | timestamp |  |  | 현재 번호 인증 완료 시각. 번호 변경 시 NULL로 초기화 |
| `is_driver` | boolean | ✓ | `false` | 기사 역할 여부. 운송 승인 여부와 별개 |
| `is_requester` | boolean | ✓ | `false` | 화주(운송 요청) 역할 여부 |
| `is_platform_admin` | boolean | ✓ | `false` | 서버에서만 부여 |
| `status` | varchar(20) | ✓ | `ACTIVE` | ACTIVE / SUSPENDED / WITHDRAWN |
| `withdrawn_at` | timestamp |  |  | 탈퇴 시각 (S6). 거래 기록 보관 기간 계산 기준 |
| `terms_agreed_at` | timestamp | ✓ |  | 이용약관 동의 시각 |
| `terms_version` | varchar(20) | ✓ |  | 동의한 이용약관 버전 (예: 2026-11-06) |
| `privacy_agreed_at` | timestamp | ✓ |  | 개인정보 수집 · 이용 동의 시각 |
| `privacy_version` | varchar(20) | ✓ |  | 동의한 개인정보 수집 · 이용 문구 버전 |
| `token_version` | int | ✓ | `0` | 토큰 무효화 버전 (S5). 로그아웃 · 비밀번호 변경 · 재설정 · 탈퇴 시 +1 |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |
| `updated_at` | timestamp |  |  | 마지막으로 고친 시각 |

**인덱스**

- `(`lower(email)`) [unique, name: 'ux_users_email_lower']`

**연결**

- 이 테이블 → 없음
- 이 테이블을 가리키는 곳 ← `companies`, `company_members`, `driver_applications`, `drivers`, `notifications`, `ratings`, `recurring_shipment_exceptions`, `recurring_shipment_offers`, `recurring_shipments`, `saved_locations`, `shipment_applications`, `shipment_assignments`, `shipment_cargo_operations`, `shipment_status_histories`, `shipment_stop_executions`, `shipments`, `user_blocks`, `vehicles`, `verification_documents`

<details><summary>CHECK 원문 (6개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_users_status` | `status IN ('ACTIVE', 'SUSPENDED', 'WITHDRAWN')` |
| `chk_users_phone_verified` | `phone_verified_at IS NULL OR phone IS NOT NULL` |
| `chk_users_agreement_version` | `length(trim(terms_version)) > 0 AND length(trim(privacy_version)) > 0` |
| `chk_users_token_version` | `token_version >= 0` |
| `chk_users_withdrawn_at` | `(status = 'WITHDRAWN') = (withdrawn_at IS NOT NULL)` |
| `chk_users_withdrawn_anonymized` | `status <> 'WITHDRAWN' OR (email = 'withdrawn-' &#124;&#124; user_id &#124;&#124; '@deleted.invalid' AND name = '탈퇴한 회원' AND phone IS NULL AND phone_verified_at IS NULL)` |

</details>

### companies

**회사 (사업체)** — 화주 회사, 운송사, 기사 본인의 개인사업체. 한 회사가 화주이면서 운송사일 수도 있음

- **행이 생길 때**: 회사 가입 · 기사 개인사업자 인증 때
- **관련**: 2차 P0 · P1

**DB가 막는 규칙**

- 사업자번호 1개만 (UNIQUE)
- 사업자 형태 `SOLE_PROPRIETOR`(개인) / `CORPORATION`(법인)
- 회사 상태 `ACTIVE` / `SUSPENDED` / `CLOSED`
- 인증 상태 3개. 승인(`APPROVED`)이면 거절 사유가 없어야 함 (`chk_company_verification_reason`)

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `company_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `company_name` | varchar(150) | ✓ |  | 회사 이름 |
| `business_number` | varchar(20) | ✓ |  | UNIQUE · 사업자등록번호. UNIQUE |
| `representative_name` | varchar(100) |  |  | 대표자 이름 |
| `phone` | varchar(20) |  |  | 회사 대표 전화 |
| `address` | varchar(255) |  |  | 회사 주소 |
| `business_type` | varchar(20) | ✓ |  | SOLE_PROPRIETOR / CORPORATION |
| `is_shipper` | boolean | ✓ | `false` | 화주 사업체 여부 |
| `is_carrier` | boolean | ✓ | `false` | 운송 사업체 여부 |
| `status` | varchar(20) | ✓ | `ACTIVE` | ACTIVE / SUSPENDED / CLOSED |
| `open_date` | date |  |  | 개업일 (사업자 진위 확인용) |
| `verification_status` | varchar(20) | ✓ | `NOT_APPROVED` | 사업자 인증 상태: NOT_APPROVED / APPROVED / SUSPENDED |
| `verified_at` | timestamp |  |  | 사업자 인증 승인 시각 |
| `verified_by_user_id` | bigint |  |  | 사업자 인증을 승인한 관리자 · → `users.user_id` |
| `verification_rejection_reason` | text |  |  | 인증 거절 사유 (승인 상태면 NULL이어야 함) |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |
| `updated_at` | timestamp |  |  | 마지막으로 고친 시각 |

**연결**

- 이 테이블 → `verified_by_user_id` → `users.user_id`
- 이 테이블을 가리키는 곳 ← `company_members`, `driver_applications`, `drivers`, `saved_locations`, `settlements`, `shipment_assignments`, `shipments`, `vehicles`, `verification_documents`

<details><summary>CHECK 원문 (4개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_company_verification_status` | `verification_status IN ('NOT_APPROVED', 'APPROVED', 'SUSPENDED')` |
| `chk_company_verification_reason` | `verification_status <> 'APPROVED' OR verification_rejection_reason IS NULL` |
| `chk_companies_business_type` | `business_type IN ('SOLE_PROPRIETOR', 'CORPORATION')` |
| `chk_companies_status` | `status IN ('ACTIVE', 'SUSPENDED', 'CLOSED')` |

</details>

### company_members

**회사 소속** — 누가 어느 회사에 소속됐는지. 소속 신청 → 승인 · 거절 → 탈퇴의 기록

- **행이 생길 때**: 회사를 만들 때(만든 사람), 소속 신청 · 초대 때
- **관련**: 수정_단순 4-3, 4-1 S6 / 2차 P3-8

**DB가 막는 규칙**

- 상태 `PENDING` / `ACTIVE` / `REJECTED` / `LEFT`
- 같은 사람 · 같은 회사의 진행 중(`PENDING` · `ACTIVE`) 소속은 1건 (`ux_company_member_active`)
- `ACTIVE`면 승인 시각 · 소속 시작 시각 필수 (`chk_company_member_active`). 회사를 만든 사람은 승인자 없이 ACTIVE
- `REJECTED`면 거절 사유 필수, `LEFT` ⇔ `left_at` 있음, 종료 ≥ 시작
- 운전자 관계 `affiliation_type`은 `DIRECT`(직영) / `JIIP`(지입), 일반 담당자는 NULL

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `company_member_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `user_id` | bigint | ✓ |  | 소속된 회원 · → `users.user_id` |
| `company_id` | bigint | ✓ |  | 소속 회사 · → `companies.company_id` |
| `affiliation_type` | varchar(20) |  |  | 회사별 운전자 관계: DIRECT / JIIP. 일반 담당자는 NULL |
| `status` | varchar(20) | ✓ | `PENDING` | PENDING / ACTIVE / REJECTED / LEFT |
| `requested_at` | timestamp | ✓ |  | 소속 신청 시각 |
| `approved_by_user_id` | bigint |  |  | 승인한 회사 관리자 (회사를 만든 사람은 NULL) · → `users.user_id` |
| `approved_at` | timestamp |  |  | 승인 시각 (ACTIVE면 필수) |
| `rejection_reason` | text |  |  | 거절 사유 (REJECTED면 필수) |
| `joined_at` | timestamp |  |  | 소속 시작 시각 (ACTIVE면 필수) |
| `left_at` | timestamp |  |  | 소속 종료 시각 (LEFT면 필수) |

**인덱스**

- 부분 UNIQUE: `ux_company_member_active` — `(user_id, company_id)` WHERE `status IN ('PENDING', 'ACTIVE')`

**연결**

- 이 테이블 → `user_id` → `users.user_id`, `company_id` → `companies.company_id`, `approved_by_user_id` → `users.user_id`
- 이 테이블을 가리키는 곳 ← `company_member_roles`, `driver_applications`, `shipment_assignments`, `vehicle_assignments`

<details><summary>CHECK 원문 (6개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_company_members_status` | `status IN ('PENDING', 'ACTIVE', 'REJECTED', 'LEFT')` |
| `chk_company_affiliation` | `affiliation_type IS NULL OR affiliation_type IN ('DIRECT', 'JIIP')` |
| `chk_company_member_period` | `left_at IS NULL OR joined_at IS NULL OR left_at >= joined_at` |
| `chk_company_member_left_at` | `(status = 'LEFT') = (left_at IS NOT NULL)` |
| `chk_company_member_active` | `status <> 'ACTIVE' OR (approved_at IS NOT NULL AND joined_at IS NOT NULL)` |
| `chk_company_member_rejected` | `status <> 'REJECTED' OR length(trim(coalesce(rejection_reason, ''))) > 0` |

</details>

### company_member_roles

**회사 내 역할** — 소속 1건이 가진 역할들 (여러 개 가능)

- **행이 생길 때**: 소속이 승인될 때, 역할을 바꿀 때
- **관련**: 2차 P0-3 (지금 코드의 member_role 대체)

**DB가 막는 규칙**

- (소속, 역할)이 기본키 → 같은 역할 중복 불가
- 역할 `ADMIN`(관리) / `DISPATCHER`(배차 담당) / `REQUESTER`(요청 담당) / `DRIVER`(기사)

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `company_member_id` | bigint | ✓ |  | 역할을 가진 소속 · → `company_members.company_member_id` |
| `role` | varchar(20) | ✓ |  | ADMIN / DISPATCHER / REQUESTER / DRIVER |

**인덱스**

- `(company_member_id, role) [pk]`

**연결**

- 이 테이블 → `company_member_id` → `company_members.company_member_id`
- 이 테이블을 가리키는 곳 ← 없음

<details><summary>CHECK 원문 (1개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_company_member_roles_role` | `role IN ('ADMIN', 'DISPATCHER', 'REQUESTER', 'DRIVER')` |

</details>

---

## 2. 기사 · 인증

### drivers

**기사** — 기사 역할을 가진 회원의 승인된 현재 정보 (면허 · 자격 · 운행 설정)

- **행이 생길 때**: 기사 가입 때 1행 (회원 1명당 1행)
- **관련**: 수정_단순 7 M2 / 2차 P3

**DB가 막는 규칙**

- 회원 1명당 1행 (`user_id` UNIQUE)
- 인증 상태 3개
- 개인사업 운송이면 본인 사업체 필수, 아니면 NULL (`chk_driver_business`)
- **승인(`APPROVED`)이면 면허 번호 · 면허 유효기간 · 화물운송 자격번호 · 승인 시각 필수** (`chk_driver_approved_license`)

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `driver_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `user_id` | bigint | ✓ |  | UNIQUE · → `users.user_id` |
| `main_location` | varchar(100) |  |  | 주 활동 지역 |
| `license_number` | varchar(50) |  |  | 운전면허 번호 |
| `license_expiry_date` | date |  |  | 관리 대상 면허 갱신 또는 적성검사 기한 |
| `freight_certificate_number` | varchar(50) |  |  | 화물운송 종사 자격번호 |
| `operates_independently` | boolean | ✓ | `false` | 승인된 개인사업 운송 여부 |
| `independent_business_company_id` | bigint |  |  | 본인 개인사업체. companies에 등록 · → `companies.company_id` |
| `verification_status` | varchar(20) | ✓ | `NOT_APPROVED` | NOT_APPROVED / APPROVED / SUSPENDED |
| `verified_at` | timestamp |  |  | 기사 인증 승인 시각 |
| `verified_by_user_id` | bigint |  |  | 기사 인증을 승인한 관리자 (자동 심사면 NULL) · → `users.user_id` |
| `is_drivable` | boolean | ✓ | `false` | 본인의 운행 가능 설정. 심사 승인과 별개 |
| `preferred_start_time` | time |  |  | 선호 운행 시작 시각 |
| `preferred_end_time` | time |  |  | 선호 운행 종료 시각 |
| `profile_image_path` | varchar(255) |  |  | 프로필 사진 경로 (2차 미사용) |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |
| `updated_at` | timestamp |  |  | 마지막으로 고친 시각 |

**연결**

- 이 테이블 → `user_id` → `users.user_id`, `independent_business_company_id` → `companies.company_id`, `verified_by_user_id` → `users.user_id`
- 이 테이블을 가리키는 곳 ← `driver_applications`, `recurring_shipment_offers`, `recurring_shipments`, `shipment_applications`, `shipment_assignments`, `vehicle_assignments`, `verification_documents`

<details><summary>CHECK 원문 (3개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_drivers_verification_status` | `verification_status IN ('NOT_APPROVED', 'APPROVED', 'SUSPENDED')` |
| `chk_driver_approved_license` | `verification_status <> 'APPROVED' OR (license_number IS NOT NULL AND license_expiry_date IS NOT NULL AND freight_certificate_number IS NOT NULL AND verified_at IS NOT NULL)` |
| `chk_driver_business` | `((operates_independently = false AND independent_business_company_id IS NULL) OR (operates_independently = true AND independent_business_company_id IS NOT NULL))` |

</details>

### driver_applications

**기사 자격 신청** — 기사 인증 신청서 (최초 · 변경 · 갱신). 특정 화물에 지원하는 `shipment_applications`와 다름

- **행이 생길 때**: 기사가 인증을 신청할 때마다
- **관련**: 1차 인증 기능, 수정_단순 7 M2 (갱신 = RENEWAL)

**DB가 막는 규칙**

- 신청 종류 `INITIAL` / `CHANGE` / `RENEWAL`, 유형 `INDIVIDUAL`(개인) / `COMPANY`(회사 소속) / `HYBRID`(혼합)
- 상태 `DRAFT` / `PENDING` / `APPROVED` / `REJECTED` / `WITHDRAWN`
- 개인 신청은 소속 관계 없음, 회사 · 혼합은 `DIRECT` / `JIIP` (작성 중 · 철회는 비어도 됨). 회사 소속 + 지입 조합은 불가
- 제출 · 승인 상태면 면허 번호 · 유효기간 필수, 유형에 맞는 사업체 · 소속 연결 필수, 제출 시각 필수
- 기사당 심사 중 신청은 1건 (`ux_driver_one_pending_application`), 최초 승인은 1건 (`ux_driver_one_approved_initial`)

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `application_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `driver_id` | bigint | ✓ |  | 신청한 기사 · → `drivers.driver_id` |
| `application_kind` | varchar(20) | ✓ |  | INITIAL / CHANGE / RENEWAL |
| `requested_type` | varchar(20) | ✓ |  | INDIVIDUAL / COMPANY / HYBRID |
| `requested_affiliation_type` | varchar(20) |  |  | 회사 · 혼합 신청의 소속 관계: DIRECT(직영) / JIIP(지입) |
| `business_number_input` | varchar(20) |  |  | 신청자가 입력한 본인 사업자번호 (개인 · 혼합) |
| `carrier_business_number_input` | varchar(20) |  |  | 신청자가 입력한 소속 운송사 사업자번호 (회사 · 혼합) |
| `main_location` | varchar(100) |  |  | 신청한 주 활동 지역 |
| `license_number` | varchar(50) |  |  | 신청한 면허 번호 (제출 · 승인 시 필수) |
| `license_expiry_date` | date |  |  | 신청한 면허 유효기간 (제출 · 승인 시 필수) |
| `freight_certificate_number` | varchar(50) |  |  | 신청한 화물운송 자격번호 |
| `independent_business_company_id` | bigint |  |  | 개인 또는 혼합 신청의 본인 사업체 · → `companies.company_id` |
| `company_member_id` | bigint |  |  | 회사 소속 또는 혼합 신청의 소속 관계 · → `company_members.company_member_id` |
| `vehicle_id` | bigint |  |  | 회사 차량 배정 전에는 NULL 가능 · → `vehicles.vehicle_id` |
| `status` | varchar(20) | ✓ | `DRAFT` | DRAFT / PENDING / APPROVED / REJECTED / WITHDRAWN |
| `submitted_at` | timestamp |  |  | 제출 시각 (DRAFT · WITHDRAWN 외에는 필수) |
| `reviewed_by_user_id` | bigint |  |  | 심사한 관리자 · → `users.user_id` |
| `reviewed_at` | timestamp |  |  | 심사 시각 |
| `rejection_reason` | text |  |  | 거절 사유 |
| `applicant_note` | text |  |  | 신청자 메모 |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |
| `updated_at` | timestamp |  |  | 마지막으로 고친 시각 |

**인덱스**

- `(driver_id, created_at)`
- `(status, submitted_at)`
- 부분 UNIQUE: `ux_driver_one_pending_application` — `(driver_id)` WHERE `status = 'PENDING'`
- 부분 UNIQUE: `ux_driver_one_approved_initial` — `(driver_id)` WHERE `status = 'APPROVED' AND application_kind = 'INITIAL'`

**연결**

- 이 테이블 → `driver_id` → `drivers.driver_id`, `independent_business_company_id` → `companies.company_id`, `company_member_id` → `company_members.company_member_id`, `vehicle_id` → `vehicles.vehicle_id`, `reviewed_by_user_id` → `users.user_id`
- 이 테이블을 가리키는 곳 ← `verification_documents`

<details><summary>CHECK 원문 (8개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_driver_application_affiliation` | `(requested_type = 'INDIVIDUAL' AND requested_affiliation_type IS NULL) OR (requested_type IN ('COMPANY', 'HYBRID') AND ((requested_affiliation_type IS NOT NULL AND requested_affiliation_type IN ('DIRECT', 'JIIP')) OR (status IN ('DRAFT', 'WITHDRAWN') AND requested_affiliation_type IS NULL)))` |
| `chk_driver_application_jiip` | `NOT (requested_type = 'COMPANY' AND requested_affiliation_type = 'JIIP')` |
| `chk_driver_application_license` | `status NOT IN ('PENDING', 'APPROVED') OR (license_number IS NOT NULL AND license_expiry_date IS NOT NULL)` |
| `chk_driver_applications_application_kind` | `application_kind IN ('INITIAL', 'CHANGE', 'RENEWAL')` |
| `chk_driver_applications_requested_type` | `requested_type IN ('INDIVIDUAL', 'COMPANY', 'HYBRID')` |
| `chk_driver_applications_status` | `status IN ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN')` |
| `chk_driver_application_type` | `status NOT IN ('PENDING', 'APPROVED') OR ((requested_type = 'INDIVIDUAL' AND independent_business_company_id IS NOT NULL AND company_member_id IS NULL) OR (requested_type = 'COMPANY' AND independent_business_company_id IS NULL AND company_member_id IS NOT NULL) OR (requested_type = 'HYBRID' AND independent_business_company_id IS NOT NULL AND company_member_id IS NOT NULL))` |
| `chk_driver_application_submission` | `status IN ('DRAFT', 'WITHDRAWN') OR submitted_at IS NOT NULL` |

</details>

### verification_documents

**확인 서류** — 기사 · 차량 · 회사 인증 서류 파일 정보

- **행이 생길 때**: 서류를 올릴 때
- **관련**: **2차 미사용** (2차_내용 1-5: 파일 업로드는 3차)

**DB가 막는 규칙**

- 대상은 기사 · 차량 · 회사 중 정확히 하나 (`chk_document_target`)
- 서류 종류 8개, 상태 `PENDING` / `APPROVED` / `REJECTED`
- 파일 크기 > 0, 만료일 ≥ 발급일

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `document_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `target_type` | varchar(20) | ✓ |  | DRIVER / VEHICLE / COMPANY |
| `driver_id` | bigint |  |  | 대상이 기사일 때 · → `drivers.driver_id` |
| `vehicle_id` | bigint |  |  | 대상이 차량일 때 · → `vehicles.vehicle_id` |
| `company_id` | bigint |  |  | 대상이 회사일 때 · → `companies.company_id` |
| `application_id` | bigint |  |  | 기사 등록 심사 신청에 연결 · → `driver_applications.application_id` |
| `document_type` | varchar(40) | ✓ |  | DRIVER_LICENSE / FREIGHT_CERTIFICATE / BUSINESS_REGISTRATION / TRANSPORT_LICENSE / VEHICLE_REGISTRATION / INSURANCE / INSPECTION / OTHER |
| `storage_key` | varchar(500) | ✓ |  | 비공개 파일 저장소 식별자 |
| `original_filename` | varchar(255) | ✓ |  | 올린 파일 이름 |
| `mime_type` | varchar(100) |  |  | 파일 형식 (image/jpeg 등) |
| `file_size_bytes` | bigint |  |  | 파일 크기 (바이트, 0보다 큼) |
| `issued_at` | date |  |  | 서류 발급일 |
| `expires_at` | date |  |  | 서류 만료일 (발급일 이후) |
| `status` | varchar(20) | ✓ | `PENDING` | PENDING / APPROVED / REJECTED |
| `uploaded_by_user_id` | bigint | ✓ |  | 올린 사람 · → `users.user_id` |
| `uploaded_at` | timestamp | ✓ |  | 올린 시각 |
| `reviewed_by_user_id` | bigint |  |  | 심사한 관리자 · → `users.user_id` |
| `reviewed_at` | timestamp |  |  | 심사 시각 |
| `rejection_reason` | text |  |  | 반려 사유 |

**인덱스**

- `(application_id, status)`
- `(driver_id, document_type)`
- `(vehicle_id, document_type)`
- `(company_id, document_type)`

**연결**

- 이 테이블 → `driver_id` → `drivers.driver_id`, `vehicle_id` → `vehicles.vehicle_id`, `company_id` → `companies.company_id`, `application_id` → `driver_applications.application_id`, `uploaded_by_user_id` → `users.user_id`, `reviewed_by_user_id` → `users.user_id`
- 이 테이블을 가리키는 곳 ← 없음

<details><summary>CHECK 원문 (6개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_verification_documents_target_type` | `target_type IN ('DRIVER', 'VEHICLE', 'COMPANY')` |
| `chk_verification_documents_document_type` | `document_type IN ('DRIVER_LICENSE', 'FREIGHT_CERTIFICATE', 'BUSINESS_REGISTRATION', 'TRANSPORT_LICENSE', 'VEHICLE_REGISTRATION', 'INSURANCE', 'INSPECTION', 'OTHER')` |
| `chk_verification_documents_status` | `status IN ('PENDING', 'APPROVED', 'REJECTED')` |
| `chk_document_target` | `((target_type = 'DRIVER' AND driver_id IS NOT NULL AND vehicle_id IS NULL AND company_id IS NULL) OR (target_type = 'VEHICLE' AND driver_id IS NULL AND vehicle_id IS NOT NULL AND company_id IS NULL) OR (target_type = 'COMPANY' AND driver_id IS NULL AND vehicle_id IS NULL AND company_id IS NOT NULL))` |
| `chk_document_size` | `file_size_bytes IS NULL OR file_size_bytes > 0` |
| `chk_document_period` | `expires_at IS NULL OR issued_at IS NULL OR expires_at >= issued_at` |

</details>

---

## 3. 차량

### vehicles

**차량** — 등록된 트럭. 주인은 개인(기사) 또는 회사

- **행이 생길 때**: 차량 등록 때
- **관련**: 수정_단순 0-1, 3-3 / 2차 P3-7

**DB가 막는 규칙**

- 차량 번호 1개만 (UNIQUE)
- 주인은 개인 또는 회사 중 하나만 (`chk_vehicle_owner`)
- 차종 5개 (`chk_vehicles_vehicle_type`), 톤수는 등록증 실제 값 그대로 (0보다 큼)
- 차량 상태 `AVAILABLE` / `MAINTENANCE` / `INACTIVE`, 인증 상태 3개

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `vehicle_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `owner_type` | varchar(20) | ✓ |  | USER / COMPANY |
| `owner_user_id` | bigint |  |  | 개인 소유일 때 주인 · → `users.user_id` |
| `owner_company_id` | bigint |  |  | 회사 소유일 때 주인 · → `companies.company_id` |
| `plate_number` | varchar(20) | ✓ |  | UNIQUE · 차량 번호. UNIQUE |
| `vehicle_type` | varchar(30) | ✓ |  | CARGO / BOX / WING_BODY / REFRIGERATED / FREEZER |
| `tonnage` | decimal(5,2) | ✓ |  | 톤 단위 |
| `cargo_length_cm` | decimal(8,2) |  |  | 적재함 길이 (cm, 선택) |
| `cargo_width_cm` | decimal(8,2) |  |  | 적재함 폭 (cm, 선택) |
| `cargo_height_cm` | decimal(8,2) |  |  | 적재함 높이 (cm, 선택) |
| `has_lift` | boolean | ✓ | `false` | 리프트(파워게이트) 장착 여부 |
| `verification_status` | varchar(20) | ✓ | `NOT_APPROVED` | NOT_APPROVED / APPROVED / SUSPENDED |
| `verified_at` | timestamp |  |  | 차량 인증 승인 시각 |
| `verified_by_user_id` | bigint |  |  | 자동 심사 시 NULL · → `users.user_id` |
| `status` | varchar(20) | ✓ | `AVAILABLE` | AVAILABLE / MAINTENANCE / INACTIVE |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |
| `updated_at` | timestamp |  |  | 마지막으로 고친 시각 |

**연결**

- 이 테이블 → `owner_user_id` → `users.user_id`, `owner_company_id` → `companies.company_id`, `verified_by_user_id` → `users.user_id`
- 이 테이블을 가리키는 곳 ← `driver_applications`, `shipment_applications`, `shipment_assignments`, `vehicle_assignments`, `vehicle_inspections`, `verification_documents`

<details><summary>CHECK 원문 (6개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_vehicles_owner_type` | `owner_type IN ('USER', 'COMPANY')` |
| `chk_vehicles_vehicle_type` | `vehicle_type IN ('CARGO', 'BOX', 'WING_BODY', 'REFRIGERATED', 'FREEZER')` |
| `chk_vehicles_status` | `status IN ('AVAILABLE', 'MAINTENANCE', 'INACTIVE')` |
| `chk_vehicle_owner` | `((owner_type = 'USER' AND owner_user_id IS NOT NULL AND owner_company_id IS NULL) OR (owner_type = 'COMPANY' AND owner_company_id IS NOT NULL AND owner_user_id IS NULL))` |
| `chk_vehicle_tonnage` | `tonnage > 0` |
| `chk_vehicle_verification_status` | `verification_status IN ('NOT_APPROVED', 'APPROVED', 'SUSPENDED')` |

</details>

### vehicle_assignments

**차량 사용 배정** — 어느 기사가 어느 차를 쓰는지 (기간 기록)

- **행이 생길 때**: 기사가 차를 등록 · 배정받을 때 시작, 바꾸거나 탈퇴하면 종료
- **관련**: 수정_단순 2-1, 4-1 S6

**DB가 막는 규칙**

- **차 1대 = 지금 쓰는 기사 1명** (`ux_vehicle_one_active_assignment`: `ended_at`이 NULL인 행은 차마다 1개)
- 종료 ≥ 시작

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `assignment_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `vehicle_id` | bigint | ✓ |  | 사용하는 차량 · → `vehicles.vehicle_id` |
| `driver_id` | bigint | ✓ |  | 사용하는 기사 · → `drivers.driver_id` |
| `company_member_id` | bigint |  |  | 회사 소속으로 사용하는 경우 지정 · → `company_members.company_member_id` |
| `assigned_at` | timestamp | ✓ |  | 이 기사가 차를 쓰기 시작한 시각 |
| `ended_at` | timestamp |  |  | 사용 종료 시각. NULL = 지금 사용 중 |

**인덱스**

- 부분 UNIQUE: `ux_vehicle_one_active_assignment` — `(vehicle_id)` WHERE `ended_at IS NULL`

**연결**

- 이 테이블 → `vehicle_id` → `vehicles.vehicle_id`, `driver_id` → `drivers.driver_id`, `company_member_id` → `company_members.company_member_id`
- 이 테이블을 가리키는 곳 ← 없음

<details><summary>CHECK 원문 (1개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_vehicle_assignment_period` | `ended_at IS NULL OR ended_at >= assigned_at` |

</details>

### vehicle_inspections

**차량 검사** — 차량 정기검사 · 보험 기록

- **행이 생길 때**: 검사 기록을 넣을 때
- **관련**: **2차 미사용** (2차_내용 1-5: 3차)

**DB가 막는 규칙**

- 결과 `PASS` / `FAIL` / `PENDING`

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `inspection_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `vehicle_id` | bigint | ✓ |  | 검사한 차량 · → `vehicles.vehicle_id` |
| `inspection_type` | varchar(30) | ✓ |  | 검사 종류 (정기검사 · 보험 등) |
| `inspection_date` | date | ✓ |  | 검사일 |
| `expiry_date` | date |  |  | 유효기간 만료일 |
| `result` | varchar(20) | ✓ |  | PASS / FAIL / PENDING |
| `notes` | text |  |  | 메모 |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |

**연결**

- 이 테이블 → `vehicle_id` → `vehicles.vehicle_id`
- 이 테이블을 가리키는 곳 ← 없음

<details><summary>CHECK 원문 (1개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_vehicle_inspections_result` | `result IN ('PASS', 'FAIL', 'PENDING')` |

</details>

---

## 4. 주소록

### saved_locations

**상하차지 주소록** — 화주가 자주 쓰는 공장 · 거래처 주소. 상차지 · 하차지를 나누지 않고 하나로

- **행이 생길 때**: "주소록에 저장" 또는 주소록 화면에서 추가
- **관련**: 수정_단순 3-6 / 2차 P2-5

**DB가 막는 규칙**

- 주인은 개인 화주 또는 회사 중 하나만 (`chk_saved_location_owner`)
- 우편번호 · 시도 · 시군구 · 좌표 필수 (요청에 그대로 복사되므로)
- 좌표 범위, 진입 가능 톤수 > 0
- 지워도 요청에는 복사본이 남음 (요청의 `*_location_id`만 NULL)

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `location_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `owner_type` | varchar(20) | ✓ |  | 주소록 주인: USER(개인 화주) / COMPANY(회사 화주) |
| `owner_company_id` | bigint |  |  | 회사 주소록일 때 회사 · → `companies.company_id` |
| `owner_user_id` | bigint |  |  | 개인 주소록일 때 회원 · → `users.user_id` |
| `name` | varchar(150) | ✓ |  | 장소 이름 (예: 평택 1공장) |
| `address` | varchar(255) | ✓ |  | 도로명 주소 (주소 검색 결과) |
| `detail_address` | varchar(255) |  |  | 상세 주소 (예: 2동 3번 게이트) |
| `zonecode` | varchar(10) | ✓ |  | 주소 검색 결과. 요청에 복사되므로 필수 (3-5) |
| `sido` | varchar(30) | ✓ |  | 시 · 도 |
| `sigungu` | varchar(50) | ✓ |  | 시 · 군 · 구 |
| `lat` | decimal(10,7) | ✓ |  | 위도 |
| `lng` | decimal(10,7) | ✓ |  | 경도 |
| `contact_name` | varchar(100) |  |  | 현장 담당자 이름 |
| `contact_phone` | varchar(20) |  |  | 현장 담당자 연락처 |
| `has_forklift` | boolean | ✓ | `false` | 지게차 있음 |
| `max_vehicle_tonnage` | decimal(5,2) |  |  | 진입 가능한 최대 톤수 (선택, 0보다 큼) |
| `notes` | text |  |  | 안내 메모 (예: 하차 예약 09~16시). 요청의 *_memo로 복사 |
| `is_favorite` | boolean | ✓ | `false` | ★ 즐겨찾기 (자주 쓰는 곳 버튼에 먼저 표시) |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |
| `updated_at` | timestamp |  |  | 마지막으로 고친 시각 |

**인덱스**

- `owner_user_id`
- `owner_company_id`

**연결**

- 이 테이블 → `owner_user_id` → `users.user_id`, `owner_company_id` → `companies.company_id`
- 이 테이블을 가리키는 곳 ← `shipments`

<details><summary>CHECK 원문 (4개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_saved_location_owner` | `(owner_type = 'USER' AND owner_user_id IS NOT NULL AND owner_company_id IS NULL) OR (owner_type = 'COMPANY' AND owner_company_id IS NOT NULL AND owner_user_id IS NULL)` |
| `chk_saved_location_lat` | `lat BETWEEN -90 AND 90` |
| `chk_saved_location_lng` | `lng BETWEEN -180 AND 180` |
| `chk_saved_location_tonnage` | `max_vehicle_tonnage IS NULL OR max_vehicle_tonnage > 0` |

</details>

---

## 5. 운송 요청 (계획)

### shipments

**운송 요청** — 트럭 **1대** 분의 운송 요청 (출발지 · 최종 도착지 · 화물 · 차량 조건 · 운임 · 상태). 여러 대면 같은 `group_id`로 여러 행

- **행이 생길 때**: 화주가 등록할 때 (여러 대면 N행), 정기 배송 스케줄러가 만들 때
- **관련**: 수정_단순 0~3, 4-2 B3, 5, 7 M1 / 2차 P2 · P4 · P5

**DB가 막는 규칙**

- **요청자**: 회사 요청이면 회사 필수, 개인이면 NULL (`chk_shipment_requester`). 등록한 사람 · 채널(WEB / PHONE / OTHER) 필수
- **경로**: 상 · 하차 우편번호 · 시도 · 시군구 · 좌표 · 주소 · 담당자 이름 · 연락처 필수, 좌표 범위 CHECK, 거리 > 0
- **왕복**: delivery는 납품지, pickup은 출발·복귀지. 복귀 방문은 RETURN으로 기록
- **화물**: 품목 7개 (기타면 품명 필수), 포장 10개 + 수량 > 0, 무게 > 0, 온도 3개 (기본값 없음), 취급 주의 3칸
- **차량**: 차종 5개 또는 NULL(무관), 톤수 10개 값 중 하나 (필수), **구간별 최대 동시 적재량 ≤ 총 무게 · ≤ 톤수 × 1,000** (합계가 아니라 동시에 실린 무게로 비교)
- **온도 ↔ 차종**: 냉장 → 냉장 · 냉동탑차, 냉동 → 냉동탑차, 냉장 · 냉동이면 차종 무관 불가 (`chk_shipment_temperature_vehicle`)
- **확인 기록 (1-5)**: 취급 불가 화물 아님 확인 시각 · 문구 버전 필수
- **일정**: 상차 시각 ≥ 등록 시각 + 1시간 (`chk_shipment_pickup_lead`), 하차 예정 · 도착 기한 ≥ 상차 시각
- **조건**: 결제 방식 3개 (필수, 기본값 없음), 독차 · 혼적, 차량 제공 방식 (NULL = 무관), 제목은 선택이지만 빈 문자열 불가
- **묶음 · 정기**: `required_vehicle_count`는 항상 1 (A안). 정기 요청이면 규칙 · 회차 · 순번 · `group_id`가 모두 있어야 하고, 아니면 모두 NULL. (회차, 순번) UNIQUE
- **상태**: `REQUESTED` / `ASSIGNED` / `PICKED_UP` / `DELIVERED` / `COMPLETED` / `CANCELLED`, 운임 ≥ 0

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `shipment_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `title` | varchar(255) |  |  | 공고 제목 (선택). NULL = 제목 없음 → 목록은 경로로 표시. 빈 문자열 불가 |
| `load_type` | varchar(20) | ✓ | `EXCLUSIVE` | EXCLUSIVE / SHARED_ALLOWED. 혼적 허용은 동의 조건이며 실제 혼적 운행 묶음은 별도 |
| `vehicle_provision_type` | varchar(20) |  |  | 차량 제공 방식 (선택): DRIVER_PROVIDED(기사 차량) / COMPANY_PROVIDED(회사 차량). NULL = 무관 (차종 무관과 같은 뜻) |
| `group_id` | uuid |  |  | 여러 차량 요청을 묶는 공통 ID. 단독 요청은 NULL. 서버에서 UUID 생성 · 복합 FK `(recurring_run_id, recurring_id, group_id)` → `recurring_shipment_runs` |
| `trip_type` | varchar(20) | ✓ | `ONE_WAY` | ONE_WAY(편도, 기본) / ROUND_TRIP(왕복: delivery는 납품지, 복귀지는 pickup) |
| `recurring_id` | bigint |  |  | 어느 정기 배송 규칙에서 생겼는지 (정기 요청일 때) · → `recurring_shipments.recurring_id` |
| `recurring_run_id` | bigint |  |  | 정기 배송 회차 (정기 요청일 때) · 복합 FK `(recurring_run_id, recurring_id, group_id)` → `recurring_shipment_runs` |
| `recurring_slot_no` | int |  |  | 회차 안에서 몇 번째 트럭인지 (1부터) |
| `request_type` | varchar(20) | ✓ |  | PERSONAL / COMPANY |
| `sender_user_id` | bigint | ✓ |  | 실제 요청한 화주 또는 회사 담당자 · → `users.user_id` |
| `sender_company_id` | bigint |  |  | 회사 명의 요청이면 그 회사 (개인 요청은 NULL) · → `companies.company_id` |
| `created_by_user_id` | bigint | ✓ |  | 실제 등록한 사용자 · → `users.user_id` |
| `request_channel` | varchar(20) | ✓ |  | WEB / PHONE / OTHER |
| `pickup_location_id` | bigint |  |  | 어느 주소록에서 왔는지. 직접 검색이면 NULL · → `saved_locations.location_id` (지우면 NULL) |
| `pickup_zonecode` | varchar(10) | ✓ |  | 상차지 우편번호 |
| `pickup_sido` | varchar(30) | ✓ |  | 상차지 시 · 도 |
| `pickup_sigungu` | varchar(50) | ✓ |  | 상차지 시 · 군 · 구 |
| `pickup_lat` | decimal(10,7) | ✓ |  | 상차지 위도 |
| `pickup_lng` | decimal(10,7) | ✓ |  | 상차지 경도 |
| `pickup_address` | varchar(255) | ✓ |  | 상차지 도로명 주소 |
| `pickup_detail_address` | varchar(255) |  |  | 상차지 상세 주소 |
| `pickup_contact_name` | varchar(100) | ✓ |  | 상차지 담당자 이름 |
| `pickup_contact_phone` | varchar(20) | ✓ |  | 상차지 담당자 연락처 |
| `pickup_memo` | text |  |  | 상차지 안내. 주소록 notes를 복사해 채울 수 있음 |
| `delivery_location_id` | bigint |  |  | 어느 주소록에서 왔는지. 직접 검색이면 NULL · → `saved_locations.location_id` (지우면 NULL) |
| `delivery_zonecode` | varchar(10) | ✓ |  | 하차지 우편번호 |
| `delivery_sido` | varchar(30) | ✓ |  | 하차지 시 · 도 |
| `delivery_sigungu` | varchar(50) | ✓ |  | 하차지 시 · 군 · 구 |
| `delivery_lat` | decimal(10,7) | ✓ |  | 납품지 위도 |
| `delivery_lng` | decimal(10,7) | ✓ |  | 납품지 경도 |
| `delivery_address` | varchar(255) | ✓ |  | 하차지(최종 도착지) 도로명 주소 |
| `delivery_detail_address` | varchar(255) |  |  | 하차지 상세 주소 |
| `delivery_contact_name` | varchar(100) | ✓ |  | 하차지 담당자(받는 분) 이름 |
| `delivery_contact_phone` | varchar(20) | ✓ |  | 하차지 담당자(받는 분) 연락처 |
| `delivery_memo` | text |  |  | 하차지 안내. 예: 하차 예약 09~16시, 출입 등록 필요 |
| `cargo_type` | varchar(30) | ✓ |  | 품목: GENERAL_GOODS / FOOD_AGRI / CONSTRUCTION / FURNITURE_APPLIANCE / PACKAGED_MACHINERY / HOUSEHOLD / OTHER |
| `cargo_description` | text |  |  | 품명 자유 입력 (예: 볼트 M8). 품목이 OTHER면 필수 |
| `cargo_packaging_type` | varchar(20) | ✓ |  | 포장 형태: PALLET / BOX / BUNDLE / SACK / TON_BAG / DRUM / ROLL / CRATE / UNPACKED / OTHER |
| `cargo_quantity` | int | ✓ |  | 포장 단위 수량 |
| `cargo_weight_kg` | decimal(10,2) | ✓ |  | 총 화물 무게 (kg, 0보다 큼). 모든 상차 항목 합계, 직행이면 실린 무게 그대로 |
| `max_onboard_weight_kg` | decimal(10,2) | ✓ |  | 구간별 최대 동시 적재량 (kg, 0보다 큼, 총 무게 이하, 톤수 × 1,000 이하). 출발 → 경유지 → 도착 각 구간에 실린 무게 중 가장 큰 값. 서버가 화물 항목으로 계산 |
| `cargo_volume_m3` | decimal(10,3) |  |  | 화물 부피 (m³, 선택) |
| `cargo_temperature` | varchar(20) | ✓ |  | 온도: AMBIENT(상온) / CHILLED(냉장) / FROZEN(냉동). 기본값 없음 → 화주가 반드시 선택 |
| `is_fragile` | boolean | ✓ | `false` | 취급 주의: 파손 주의 |
| `is_non_stackable` | boolean | ✓ | `false` | 취급 주의: 위로 쌓기 금지 |
| `keep_dry` | boolean | ✓ | `false` | 취급 주의: 습기 주의 |
| `excluded_cargo_confirmed_at` | timestamp | ✓ |  | 화주가 "취급 불가 화물 아님"에 체크한 시각 |
| `excluded_cargo_notice_version` | varchar(20) | ✓ |  | 체크 당시 확인 문구 버전 (예: 2026-11-06). 문구 원문은 버전별로 코드·문서에 보관 |
| `required_vehicle_type` | varchar(30) |  |  | CARGO / BOX / WING_BODY / REFRIGERATED / FREEZER. NULL은 차종 무관 |
| `required_tonnage` | decimal(5,2) | ✓ |  | 1.0 / 1.4 / 2.5 / 3.5 / 5.0 / 8.0 / 11.0 / 14.0 / 18.0 / 25.0 중 하나. 무관 없음 |
| `required_vehicle_count` | int | ✓ | `1` | 이 요청 행의 필요 차량 대수. 항상 1. 여러 대는 같은 group_id로 요청 행을 생성 |
| `distance_km` | decimal(8,1) | ✓ |  | 출발지 → 경유지 → 최종 도착지 전체 경로의 예상 도로 주행 거리(km). 왕복은 복귀까지 포함. 좌표로 자동 계산 (직선거리 × 1.3, 지도 키가 없으면 직접 입력) |
| `requires_lift` | boolean | ✓ | `false` | 리프트 달린 차가 필요함 |
| `requires_driver_loading` | boolean | ✓ | `false` | 기사 상하차 작업 필요 여부 |
| `pickup_at` | timestamp | ✓ |  | 상차 예정 일시 |
| `delivery_at` | timestamp |  |  | 하차 예정 일시 |
| `delivery_due_at` | timestamp |  |  | 전체 운송 완료 기한. 왕복은 복귀 기한 |
| `return_at` | timestamp |  |  | 예상 복귀 일시. 현재 미사용 |
| `estimated_fare` | decimal(12,2) |  |  | 서버가 계산한 예상 운임 |
| `agreed_fare` | decimal(12,2) |  |  | 배차 확정 시점의 최종 운임 (견적 협의 단계는 없음). 기사 지급액과 별개 |
| `vat_included` | boolean | ✓ | `false` | 운임에 부가세 포함 여부 |
| `payment_method` | varchar(20) | ✓ |  | 결제 방식 (B3): RECEIPT(인수증 · 후불) / PREPAID(선불) / COD(착불). 기본값 없음 → 화주가 반드시 선택 |
| `is_urgent` | boolean | ✓ | `false` | 긴급 운송 여부 (B3) |
| `status` | varchar(30) | ✓ | `REQUESTED` | REQUESTED(배차 대기 · 기사에게 공개) / ASSIGNED / PICKED_UP / DELIVERED / COMPLETED / CANCELLED. 견적 협의 단계 없음 (운임은 서버 자동 계산) |
| `notes` | text |  |  | 요청 사항 (전체 메모) |
| `requested_at` | timestamp | ✓ |  | 요청 등록 시각 (상차 시각은 이보다 1시간 이상 뒤) |
| `updated_at` | timestamp |  |  | 마지막으로 고친 시각 |

**인덱스**

- `(recurring_run_id, recurring_slot_no) [unique, name: 'ux_shipment_recurring_slot']`
- `recurring_id [name: 'ix_shipments_recurring_id']`
- `delivery_location_id`
- `pickup_location_id`
- `group_id [name: 'ix_shipments_group_id']`
- `(sender_user_id, requested_at)`
- `(sender_company_id, requested_at)`
- `(status, pickup_at)`

**연결**

- 이 테이블 → `sender_user_id` → `users.user_id`, `sender_company_id` → `companies.company_id`, `created_by_user_id` → `users.user_id`, `pickup_location_id` → `saved_locations.location_id` (지우면 NULL), `delivery_location_id` → `saved_locations.location_id` (지우면 NULL), `recurring_id` → `recurring_shipments.recurring_id`, `(recurring_run_id, recurring_id, group_id)` → `recurring_shipment_runs.(recurring_run_id, recurring_id, group_id)`
- 이 테이블을 가리키는 곳 ← `notifications`, `recurring_shipment_offers`, `recurring_shipments`, `shipment_applications`, `shipment_assignments`, `shipment_cargo_items`, `shipment_status_histories`, `shipment_stops`

<details><summary>CHECK 원문 (34개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_shipment_title` | `title IS NULL OR length(trim(title)) > 0` |
| `chk_shipment_load_type` | `load_type IN ('EXCLUSIVE', 'SHARED_ALLOWED')` |
| `chk_shipment_vehicle_provision` | `vehicle_provision_type IS NULL OR vehicle_provision_type IN ('DRIVER_PROVIDED', 'COMPANY_PROVIDED')` |
| `chk_shipment_recurrence_link` | `(recurring_id IS NULL AND recurring_run_id IS NULL AND recurring_slot_no IS NULL) OR (recurring_id IS NOT NULL AND recurring_run_id IS NOT NULL AND recurring_slot_no IS NOT NULL AND recurring_slot_no > 0 AND group_id IS NOT NULL)` |
| `chk_shipment_trip_type` | `trip_type IN ('ONE_WAY', 'ROUND_TRIP')` |
| `chk_shipment_delivery_lng` | `delivery_lng BETWEEN -180 AND 180` |
| `chk_shipment_delivery_lat` | `delivery_lat BETWEEN -90 AND 90` |
| `chk_shipment_pickup_lng` | `pickup_lng BETWEEN -180 AND 180` |
| `chk_shipment_pickup_lat` | `pickup_lat BETWEEN -90 AND 90` |
| `chk_shipment_distance` | `distance_km > 0` |
| `chk_shipments_request_type` | `request_type IN ('PERSONAL', 'COMPANY')` |
| `chk_shipments_request_channel` | `request_channel IN ('WEB', 'PHONE', 'OTHER')` |
| `chk_shipments_status` | `status IN ('REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'COMPLETED', 'CANCELLED')` |
| `chk_shipment_required_vehicle_count` | `required_vehicle_count = 1` |
| `chk_shipment_requester` | `((request_type = 'PERSONAL' AND sender_company_id IS NULL) OR (request_type = 'COMPANY' AND sender_company_id IS NOT NULL))` |
| `chk_cargo_quantity` | `cargo_quantity > 0` |
| `chk_cargo_weight` | `cargo_weight_kg > 0` |
| `chk_shipment_vehicle_type` | `required_vehicle_type IS NULL OR required_vehicle_type IN ('CARGO', 'BOX', 'WING_BODY', 'REFRIGERATED', 'FREEZER')` |
| `chk_shipment_required_tonnage` | `required_tonnage IN (1.0, 1.4, 2.5, 3.5, 5.0, 8.0, 11.0, 14.0, 18.0, 25.0)` |
| `chk_shipment_onboard_weight` | `max_onboard_weight_kg > 0` |
| `chk_shipment_onboard_le_total` | `max_onboard_weight_kg <= cargo_weight_kg` |
| `chk_shipment_weight_tonnage` | `max_onboard_weight_kg <= required_tonnage * 1000` |
| `chk_shipment_cargo_type` | `cargo_type IN ('GENERAL_GOODS', 'FOOD_AGRI', 'CONSTRUCTION', 'FURNITURE_APPLIANCE', 'PACKAGED_MACHINERY', 'HOUSEHOLD', 'OTHER')` |
| `chk_shipment_other_cargo_description` | `cargo_type <> 'OTHER' OR length(trim(coalesce(cargo_description, ''))) > 0` |
| `chk_shipment_packaging_type` | `cargo_packaging_type IN ('PALLET', 'BOX', 'BUNDLE', 'SACK', 'TON_BAG', 'DRUM', 'ROLL', 'CRATE', 'UNPACKED', 'OTHER')` |
| `chk_shipment_cargo_temperature` | `cargo_temperature IN ('AMBIENT', 'CHILLED', 'FROZEN')` |
| `chk_shipment_temperature_vehicle` | `cargo_temperature = 'AMBIENT' OR (cargo_temperature = 'CHILLED' AND COALESCE(required_vehicle_type, '') IN ('REFRIGERATED', 'FREEZER')) OR (cargo_temperature = 'FROZEN' AND COALESCE(required_vehicle_type, '') = 'FREEZER')` |
| `chk_shipment_excluded_cargo_version` | `length(trim(excluded_cargo_notice_version)) > 0` |
| `chk_shipment_payment_method` | `payment_method IN ('RECEIPT', 'PREPAID', 'COD')` |
| `chk_shipment_pickup_lead` | `pickup_at >= requested_at + interval '1 hour'` |
| `chk_shipment_schedule` | `delivery_at IS NULL OR delivery_at >= pickup_at` |
| `chk_shipment_due` | `delivery_due_at IS NULL OR delivery_due_at >= pickup_at` |
| `chk_estimated_fare` | `estimated_fare IS NULL OR estimated_fare >= 0` |
| `chk_agreed_fare` | `agreed_fare IS NULL OR agreed_fare >= 0` |

</details>

### shipment_stops

**중간 경유지 (계획)** — 출발지와 최종 도착지 사이에 들르는 곳. 요청 1건에 최대 2곳

- **행이 생길 때**: 요청 등록 때 (경유지가 있으면)
- **관련**: 수정_단순 5-1 · 5-3 / 2차 P4-1

**DB가 막는 규칙**

- 순서 1 또는 2, 요청당 같은 순서 1개 (`ux_shipment_stop_seq`)
- 작업 `PICKUP` / `DROPOFF` / `BOTH`만 (상하차 없는 방문 `VISIT`은 저장 불가, 범위 밖)
- 주소 · 우편번호 · 시도 · 좌표 · 담당자 · 예정 시각 필수, 좌표 범위
- (경유지, 요청) UNIQUE → 화물 항목 · 실행 기록이 **같은 요청의 경유지만** 가리키게 함

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `stop_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `shipment_id` | bigint | ✓ |  | 어느 요청의 경유지인지 · → `shipments.shipment_id` |
| `seq` | int | ✓ |  | 경유 순서 (1 또는 2) |
| `stop_type` | varchar(20) | ✓ |  | 경유지 작업: PICKUP(상차) / DROPOFF(하차) / BOTH(하차 + 상차) |
| `address` | varchar(255) | ✓ |  | 경유지 도로명 주소 |
| `detail_address` | varchar(255) |  |  | 경유지 상세 주소 |
| `zonecode` | varchar(10) | ✓ |  | 주소 검색 결과 (3-5와 같은 규칙) |
| `sido` | varchar(30) | ✓ |  | 경유지 시 · 도 |
| `sigungu` | varchar(50) | ✓ |  | 경유지 시 · 군 · 구 |
| `lat` | decimal(10,7) | ✓ |  | 경유지 위도 |
| `lng` | decimal(10,7) | ✓ |  | 경유지 경도 |
| `contact_name` | varchar(100) | ✓ |  | 경유지 담당자 이름 |
| `contact_phone` | varchar(20) | ✓ |  | 경유지 담당자 연락처 |
| `memo` | text |  |  | 경유지 안내 메모 |
| `scheduled_at` | timestamp | ✓ |  | 경유지 예정 시각 |

**인덱스**

- `(stop_id, shipment_id) [unique, name: 'ux_stop_shipment_link']`
- `(shipment_id, seq) [unique, name: 'ux_shipment_stop_seq']`

**연결**

- 이 테이블 → `shipment_id` → `shipments.shipment_id`
- 이 테이블을 가리키는 곳 ← `shipment_cargo_items`, `shipment_stop_executions`

<details><summary>CHECK 원문 (4개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_stop_seq` | `seq BETWEEN 1 AND 2` |
| `chk_stop_type` | `stop_type IN ('PICKUP', 'DROPOFF', 'BOTH')` |
| `chk_stop_lat` | `lat BETWEEN -90 AND 90` |
| `chk_stop_lng` | `lng BETWEEN -180 AND 180` |

</details>

### shipment_cargo_items

**화물 항목 (계획)** — 경유지가 있을 때 화물을 나눈 단위. 항목마다 어디서 싣고 어디서 내리는지

- **행이 생길 때**: 요청 등록 때 (경유지가 있으면)
- **관련**: 수정_단순 5-3 / 2차 P4-1

**DB가 막는 규칙**

- 일반 화물은 상차 지점 NULL = 출발지, 하차 지점 NULL = 납품지. 두 경유지가 지정되면 서로 달라야 함
- 복귀 화물은 returns_to_origin=true, delivery_stop_id=NULL. pickup_stop_id=NULL이면 납품지에서 상차
- 무게 > 0 · 수량 > 0, 수량 단위는 포장 형태 10개 (`chk_cargo_item_quantity_unit`)
- 무게 `decimal(10,2)` · 수량 `int` → 요청의 요약 무게 · 수량과 단위가 같아 합계가 정확히 맞음
- 상 · 하차 지점은 복합 FK로 **같은 요청의 경유지**만 가리킬 수 있음

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `cargo_item_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `shipment_id` | bigint | ✓ |  | 어느 요청의 화물인지 · → `shipments.shipment_id` |
| `name` | varchar(150) | ✓ |  | 화물 항목 이름 (예: 볼트 상자) |
| `description` | text |  |  | 항목 설명 |
| `weight_kg` | decimal(10,2) | ✓ |  | shipments.cargo_weight_kg와 같은 자리수 (합계가 정확히 맞도록) |
| `quantity` | int | ✓ |  | shipments.cargo_quantity와 같은 정수 |
| `quantity_unit` | varchar(20) | ✓ |  | PALLET / BOX / BUNDLE / SACK / TON_BAG / DRUM / ROLL / CRATE / UNPACKED / OTHER. shipments.cargo_packaging_type과 같은 값 |
| `pickup_stop_id` | bigint |  |  | NULL이면 최초 상차지. 복귀 화물은 NULL이면 납품지에서 상차 · 복합 FK `(pickup_stop_id, shipment_id)` → `shipment_stops` |
| `delivery_stop_id` | bigint |  |  | NULL이면 납품지. returns_to_origin이면 출발지 복귀 시 하차 · 복합 FK `(delivery_stop_id, shipment_id)` → `shipment_stops` |
| `returns_to_origin` | boolean | ✓ | `false` | 출발지 복귀 시 하차 여부 |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |

**인덱스**

- `shipment_id`
- `(pickup_stop_id, shipment_id)`
- `(delivery_stop_id, shipment_id)`
- `(cargo_item_id, shipment_id) [unique, name: 'ux_cargo_item_shipment']`

**연결**

- 이 테이블 → `shipment_id` → `shipments.shipment_id`, `(pickup_stop_id, shipment_id)` → `shipment_stops.(stop_id, shipment_id)`, `(delivery_stop_id, shipment_id)` → `shipment_stops.(stop_id, shipment_id)`
- 이 테이블을 가리키는 곳 ← `shipment_cargo_operations`

<details><summary>CHECK 원문 (5개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_cargo_item_weight` | `weight_kg > 0` |
| `chk_cargo_item_quantity` | `quantity > 0` |
| `chk_cargo_item_quantity_unit` | `quantity_unit IN ('PALLET', 'BOX', 'BUNDLE', 'SACK', 'TON_BAG', 'DRUM', 'ROLL', 'CRATE', 'UNPACKED', 'OTHER')` |
| `chk_cargo_item_return_route` | `NOT returns_to_origin OR delivery_stop_id IS NULL` |
| `chk_cargo_item_route` | `pickup_stop_id IS NULL OR delivery_stop_id IS NULL OR pickup_stop_id <> delivery_stop_id` |

</details>

---

## 6. 지원 · 배차

### shipment_applications

**운송 지원서** — 기사가 특정 요청에 "이 트럭으로 가겠다"고 지원한 기록

- **행이 생길 때**: 기사가 지원할 때마다 **새 행** (예전 행은 고치지 않음)
- **관련**: 수정_단순 2-2 / 2차 P3-3 · P3-4

**DB가 막는 규칙**

- 상태 `PENDING` / `SELECTED` / `REJECTED` / `WITHDRAWN` / `CANCELLED`(선정 후 배차 취소)
- 같은 요청 · 같은 기사의 진행 중(`PENDING` · `SELECTED`) 지원서는 1건 (`ux_application_one_active`)
- `SELECTED` · `CANCELLED`는 차량 필수 (어떤 트럭으로 선정됐었는지 보존)
- `CANCELLED` ⇔ `cancelled_at`, `WITHDRAWN` ⇔ `withdrawn_at`
- (지원서, 요청, 기사, 차량) UNIQUE → 배차가 이 4개 묶음으로 지원서를 가리킴

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `shipment_application_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `shipment_id` | bigint | ✓ |  | 지원한 요청 · → `shipments.shipment_id` |
| `driver_id` | bigint | ✓ |  | 지원한 기사 · → `drivers.driver_id` |
| `vehicle_id` | bigint |  |  | 개인 차량으로 지원 시 지정 가능. 회사 차량은 선정 시 지정 가능 · → `vehicles.vehicle_id` |
| `message` | text |  |  | 담당자에게 전달할 내용 |
| `status` | varchar(20) | ✓ | `PENDING` | PENDING / SELECTED / REJECTED / WITHDRAWN / CANCELLED. CANCELLED = 선정 후 배차가 취소됨 |
| `applied_at` | timestamp | ✓ |  | 지원 시각 |
| `reviewed_by_user_id` | bigint |  |  | 선정 · 거절한 사람 (화주 · 회사 담당자) · → `users.user_id` |
| `reviewed_at` | timestamp |  |  | 선정 · 거절한 시각 |
| `rejection_reason` | text |  |  | 거절 사유 |
| `withdrawn_at` | timestamp |  |  | 기사가 철회한 시각 (WITHDRAWN이면 필수) |
| `cancelled_at` | timestamp |  |  | 선정된 지원서의 배차가 취소된 시각 |
| `updated_at` | timestamp |  |  | 마지막으로 고친 시각 |

**인덱스**

- `(shipment_id, driver_id)`
- `(shipment_application_id, shipment_id, driver_id, vehicle_id) [unique]`
- `(shipment_id, status)`
- `(driver_id, status)`
- 부분 UNIQUE: `ux_application_one_active` — `(shipment_id, driver_id)` WHERE `status IN ('PENDING', 'SELECTED')`

**연결**

- 이 테이블 → `shipment_id` → `shipments.shipment_id`, `driver_id` → `drivers.driver_id`, `vehicle_id` → `vehicles.vehicle_id`, `reviewed_by_user_id` → `users.user_id`
- 이 테이블을 가리키는 곳 ← `shipment_assignments`

<details><summary>CHECK 원문 (4개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_shipment_application_status` | `status IN ('PENDING', 'SELECTED', 'REJECTED', 'WITHDRAWN', 'CANCELLED')` |
| `chk_selected_application_vehicle` | `status NOT IN ('SELECTED', 'CANCELLED') OR vehicle_id IS NOT NULL` |
| `chk_application_cancelled_at` | `(status = 'CANCELLED') = (cancelled_at IS NOT NULL)` |
| `chk_application_withdrawn_at` | `(status = 'WITHDRAWN') = (withdrawn_at IS NOT NULL)` |

</details>

### shipment_assignments

**배차** — 요청 1건(트럭 1대)에 확정된 기사 · 차량. 재배차하면 예전 행은 끝내고 새 행

- **행이 생길 때**: 지원서 선정, 회사 직접 배차, 정기 운송 우선 제안 수락 때
- **관련**: 수정_단순 2-2, 7 M4 / 2차 P3 · P4

**DB가 막는 규칙**

- 상태 `PENDING` / `ACCEPTED` / `DEPARTED` / `PICKED_UP` / `DELIVERED` / `REJECTED` / `CANCELLED` / `COMPLETED`
- 요청당 진행 중 배차 1건 (`ux_assignment_one_active_per_shipment`), 같은 요청에 같은 기사 · 같은 차량 중복 불가 (`ux_shipment_driver_slot` · `ux_shipment_vehicle_slot`) — 취소 · 거절 배차는 제외
- 지원서에서 왔으면 복합 FK로 **지원서와 요청 · 기사 · 차량이 같아야** 함 (회사 직접 배차는 지원서 NULL)
- 종료 ≥ 시작
- (배차, 요청) · (배차, 요청, 기사) UNIQUE → 실행 기록 · 정산 · 평가 · 제안이 이 묶음으로 가리킴

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `shipment_assignment_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `shipment_id` | bigint | ✓ |  | 배차된 요청 · → `shipments.shipment_id` |
| `driver_id` | bigint | ✓ |  | 배차된 기사 · → `drivers.driver_id` |
| `vehicle_id` | bigint | ✓ |  | 배차된 차량 · → `vehicles.vehicle_id` |
| `shipment_application_id` | bigint |  |  | 기사 신청을 선정한 배차면 연결. 회사 직접 배차면 NULL · 복합 FK `(shipment_application_id, shipment_id, driver_id, vehicle_id)` → `shipment_applications` |
| `carrier_company_id` | bigint |  |  | 운송 수행 사업체. 기사 본인의 개인사업체도 연결 가능 · → `companies.company_id` |
| `company_member_id` | bigint |  |  | 해당 회사 소속으로 배차한 경우 지정 · → `company_members.company_member_id` |
| `assigned_by_user_id` | bigint | ✓ |  | 배차를 만든 사람 (선정한 화주 · 회사 담당자, 정기 제안 수락이면 기사) · → `users.user_id` |
| `status` | varchar(20) | ✓ | `PENDING` | PENDING / ACCEPTED / DEPARTED / PICKED_UP / DELIVERED / REJECTED / CANCELLED / COMPLETED |
| `assigned_at` | timestamp | ✓ |  | 배차를 만든 시각 |
| `accepted_at` | timestamp |  |  | 배차 확정(ACCEPTED) 시각 |
| `departed_at` | timestamp |  |  | 실제 출발 시각 |
| `picked_up_at` | timestamp |  |  | 실제 상차 완료 시각 |
| `delivered_at` | timestamp |  |  | 실제 하차 완료 시각 |
| `ended_at` | timestamp |  |  | 배차가 끝난 시각 (완료 확인 · 취소 · 거절) |
| `cancellation_reason` | text |  |  | 취소 · 거절 사유 |

**인덱스**

- `(shipment_assignment_id, shipment_id) [unique, name: 'ux_assignment_shipment_link']`
- `(shipment_assignment_id, shipment_id, driver_id) [unique, name: 'ux_assignment_driver_link']`
- `(shipment_id, status)`
- `(driver_id, status)`
- `(vehicle_id, status)`
- `(shipment_application_id)`
- 부분 UNIQUE: `ux_shipment_driver_slot` — `(shipment_id, driver_id)` WHERE `status NOT IN ('REJECTED', 'CANCELLED')`
- 부분 UNIQUE: `ux_shipment_vehicle_slot` — `(shipment_id, vehicle_id)` WHERE `status NOT IN ('REJECTED', 'CANCELLED')`
- 부분 UNIQUE: `ux_assignment_one_active_per_shipment` — `(shipment_id)` WHERE `status NOT IN ('REJECTED', 'CANCELLED')`

**연결**

- 이 테이블 → `shipment_id` → `shipments.shipment_id`, `driver_id` → `drivers.driver_id`, `vehicle_id` → `vehicles.vehicle_id`, `(shipment_application_id, shipment_id, driver_id, vehicle_id)` → `shipment_applications.(shipment_application_id, shipment_id, driver_id, vehicle_id)`, `carrier_company_id` → `companies.company_id`, `company_member_id` → `company_members.company_member_id`, `assigned_by_user_id` → `users.user_id`
- 이 테이블을 가리키는 곳 ← `ratings`, `recurring_shipment_offers`, `settlements`, `shipment_status_histories`, `shipment_stop_executions`

<details><summary>CHECK 원문 (2개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_shipment_assignment_status` | `status IN ('PENDING', 'ACCEPTED', 'DEPARTED', 'PICKED_UP', 'DELIVERED', 'REJECTED', 'CANCELLED', 'COMPLETED')` |
| `chk_shipment_assignment_period` | `ended_at IS NULL OR ended_at >= assigned_at` |

</details>

---

## 7. 운행 기록 (실행)

### shipment_stop_executions

**지점 실행 기록** — 배차별로 각 지점(출발지 · 경유지 · 최종 도착지)에 실제로 도착 · 완료한 기록과 인수자

- **행이 생길 때**: 배차 확정 후 지점마다 1행 (재배차하면 새 배차의 행을 새로)
- **관련**: 수정_단순 5-3 / 2차 P4-4

**DB가 막는 규칙**

- 방문 종류 `PICKUP`(출발지) / `STOP`(경유지) / `DELIVERY`(납품지) / `RETURN`(복귀지). 경유지 번호는 `STOP`일 때만
- 배차당 출발지 · 납품지 · 복귀지 실행 각 1건, 경유지별 1건 (`ux_assignment_pickup_execution` · `delivery` · `stop`)
- 완료하려면 도착 시각이 먼저 있어야 하고 완료 ≥ 도착
- **납품·복귀 하차를 완료하면 인수자 이름 필수** (`chk_execution_delivery_receiver`)
- 배차 · 경유지 모두 복합 FK로 같은 요청인지 DB가 확인

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `stop_execution_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `shipment_assignment_id` | bigint | ✓ |  | 어느 배차의 실행인지 · 복합 FK `(shipment_assignment_id, shipment_id)` → `shipment_assignments` |
| `shipment_id` | bigint | ✓ |  | 요청 번호 (배차 · 경유지와 같은 요청인지 DB가 확인) · 복합 FK `(shipment_assignment_id, shipment_id)` → `shipment_assignments` |
| `visit_role` | varchar(20) | ✓ |  | PICKUP / STOP / DELIVERY / RETURN |
| `stop_id` | bigint |  |  | STOP일 때 경유지. 최초 상차/납품/복귀는 NULL · 복합 FK `(stop_id, shipment_id)` → `shipment_stops` |
| `arrived_at` | timestamp |  |  | 기사가 그 지점에 도착한 시각 |
| `completed_at` | timestamp |  |  | 그 지점 작업을 끝낸 시각 (도착 이후) |
| `receiver_name` | varchar(100) |  |  | 인수자 이름 (납품·복귀 완료 시 필수) |
| `recorded_by_user_id` | bigint |  |  | 기록한 사람 (보통 기사) · → `users.user_id` |
| `memo` | text |  |  | 현장 메모 |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |

**인덱스**

- `(stop_execution_id, shipment_id) [unique, name: 'ux_stop_execution_shipment']`
- `(shipment_assignment_id, shipment_id)`
- `(stop_id, shipment_id)`
- 부분 UNIQUE: `ux_assignment_pickup_execution` — `(shipment_assignment_id)` WHERE `visit_role = 'PICKUP'`
- 부분 UNIQUE: `ux_assignment_return_execution` — `(shipment_assignment_id)` WHERE `visit_role = 'RETURN'`
- 부분 UNIQUE: `ux_assignment_delivery_execution` — `(shipment_assignment_id)` WHERE `visit_role = 'DELIVERY'`
- 부분 UNIQUE: `ux_assignment_stop_execution` — `(shipment_assignment_id, stop_id)` WHERE `visit_role = 'STOP'`

**연결**

- 이 테이블 → `(shipment_assignment_id, shipment_id)` → `shipment_assignments.(shipment_assignment_id, shipment_id)`, `(stop_id, shipment_id)` → `shipment_stops.(stop_id, shipment_id)`, `recorded_by_user_id` → `users.user_id`
- 이 테이블을 가리키는 곳 ← `shipment_cargo_operations`

<details><summary>CHECK 원문 (4개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_execution_role` | `visit_role IN ('PICKUP', 'STOP', 'DELIVERY', 'RETURN')` |
| `chk_execution_stop` | `(visit_role = 'STOP' AND stop_id IS NOT NULL) OR (visit_role IN ('PICKUP', 'DELIVERY', 'RETURN') AND stop_id IS NULL)` |
| `chk_execution_completion` | `completed_at IS NULL OR (arrived_at IS NOT NULL AND completed_at >= arrived_at)` |
| `chk_execution_delivery_receiver` | `visit_role NOT IN ('DELIVERY', 'RETURN') OR completed_at IS NULL OR length(trim(coalesce(receiver_name, ''))) > 0` |

</details>

### shipment_cargo_operations

**화물 상 · 하차 작업** — 지점 실행 1건에서 화물 항목별로 실제 싣고 내린 수량 · 무게

- **행이 생길 때**: 지점 작업을 완료할 때
- **관련**: 수정_단순 5-3 / 2차 P4-4

**DB가 막는 규칙**

- 작업 `LOAD`(상차) / `UNLOAD`(하차), 무게 > 0 · 수량 > 0
- (실행, 항목, 작업 종류)당 1행 (`ux_cargo_operation_once`)
- 실행 · 항목 모두 복합 FK로 같은 요청인지 DB가 확인

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `cargo_operation_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `stop_execution_id` | bigint | ✓ |  | 어느 지점 실행에서의 작업인지 · 복합 FK `(stop_execution_id, shipment_id)` → `shipment_stop_executions` |
| `cargo_item_id` | bigint | ✓ |  | 어느 화물 항목인지 · 복합 FK `(cargo_item_id, shipment_id)` → `shipment_cargo_items` |
| `shipment_id` | bigint | ✓ |  | 요청 번호 (실행 · 항목과 같은 요청인지 DB가 확인) · 복합 FK `(stop_execution_id, shipment_id)` → `shipment_stop_executions` |
| `operation_type` | varchar(20) | ✓ |  | LOAD / UNLOAD |
| `weight_kg` | decimal(10,2) | ✓ |  | shipments.cargo_weight_kg와 같은 자리수 (합계가 정확히 맞도록) |
| `quantity` | int | ✓ |  | shipments.cargo_quantity와 같은 정수 |
| `performed_at` | timestamp | ✓ |  | 작업 시각 |
| `performed_by_user_id` | bigint |  |  | 작업을 기록한 사람 · → `users.user_id` |
| `memo` | text |  |  | 메모 (계획과 수량이 다를 때 등) |

**인덱스**

- `(stop_execution_id, cargo_item_id, operation_type) [unique, name: 'ux_cargo_operation_once']`
- `(cargo_item_id, shipment_id)`

**연결**

- 이 테이블 → `(stop_execution_id, shipment_id)` → `shipment_stop_executions.(stop_execution_id, shipment_id)`, `(cargo_item_id, shipment_id)` → `shipment_cargo_items.(cargo_item_id, shipment_id)`, `performed_by_user_id` → `users.user_id`
- 이 테이블을 가리키는 곳 ← 없음

<details><summary>CHECK 원문 (3개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_cargo_operation_type` | `operation_type IN ('LOAD', 'UNLOAD')` |
| `chk_cargo_operation_weight` | `weight_kg > 0` |
| `chk_cargo_operation_quantity` | `quantity > 0` |

</details>

---

## 8. 정기 배송

### recurring_shipments

**정기 배송 규칙** — "이 요청을 매주 화 · 금 09:00에 반복" 같은 규칙. 원본 요청을 틀로 복사

- **행이 생길 때**: 화주가 요청 상세에서 정기 배송을 설정할 때
- **관련**: 수정_단순 5-2 / 2차 P5-1

**DB가 막는 규칙**

- 반복 요일은 `MON`~`SUN`을 쉼표로 (`chk_recurring_days`), 종료일 ≥ 시작일, 대수 > 0
- 상태 `ACTIVE` / `PAUSED` / `ENDED`
- **만든 사람 · 1-5 확인 시각 · 문구 버전 필수**, 버전은 빈 값 불가 (`chk_recurring_excluded_cargo_version`)

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `recurring_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `template_shipment_id` | bigint | ✓ |  | 틀로 쓰는 원본 요청 (조건을 복사) · → `shipments.shipment_id` |
| `repeat_days` | varchar(27) | ✓ |  | 반복 요일 (예: TUE,FRI). MON~SUN을 쉼표로 |
| `pickup_time` | time | ✓ |  | 상차 시각 (예: 09:00) |
| `start_date` | date | ✓ |  | 반복 시작일 |
| `end_date` | date | ✓ |  | 반복 종료일 (시작일 이후) |
| `vehicle_count` | int | ✓ | `1` | 회차마다 만들 트럭 대수 (0보다 큼) |
| `preferred_driver_id` | bigint |  |  | 우선 배정할 기사 (없으면 NULL) · → `drivers.driver_id` |
| `status` | varchar(20) | ✓ | `ACTIVE` | 규칙 상태: ACTIVE / PAUSED(일시 정지) / ENDED(종료) |
| `created_by_user_id` | bigint | ✓ |  | 정기 배송 규칙을 만든 사람 · → `users.user_id` |
| `excluded_cargo_confirmed_at` | timestamp | ✓ |  | 규칙을 만들 때 "취급 불가 화물 아님"에 체크한 시각 (1-5). 자동 생성 요청에 복사 |
| `excluded_cargo_notice_version` | varchar(20) | ✓ |  | 체크 당시 확인 문구 버전. 자동 생성 요청에 복사 |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |
| `updated_at` | timestamp |  |  | 마지막으로 고친 시각 |

**인덱스**

- `template_shipment_id [name: 'ix_recurring_template']`
- `preferred_driver_id [name: 'ix_recurring_driver']`
- `(status, start_date, end_date) [name: 'ix_recurring_schedule']`

**연결**

- 이 테이블 → `created_by_user_id` → `users.user_id`, `template_shipment_id` → `shipments.shipment_id`, `preferred_driver_id` → `drivers.driver_id`
- 이 테이블을 가리키는 곳 ← `recurring_shipment_exceptions`, `recurring_shipment_runs`, `shipments`

<details><summary>CHECK 원문 (5개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_recurring_days` | `repeat_days ~ '^(MON&#124;TUE&#124;WED&#124;THU&#124;FRI&#124;SAT&#124;SUN)(,(MON&#124;TUE&#124;WED&#124;THU&#124;FRI&#124;SAT&#124;SUN))*$'` |
| `chk_recurring_period` | `end_date >= start_date` |
| `chk_recurring_vehicle_count` | `vehicle_count > 0` |
| `chk_recurring_status` | `status IN ('ACTIVE', 'PAUSED', 'ENDED')` |
| `chk_recurring_excluded_cargo_version` | `length(trim(excluded_cargo_notice_version)) > 0` |

</details>

### recurring_shipment_runs

**정기 배송 회차** — 규칙에서 날짜별로 실제 만든 1회분 (그날의 요청 묶음)

- **행이 생길 때**: 스케줄러가 3일 뒤 날짜를 만들 때
- **관련**: 수정_단순 5-2 / 2차 P5-2

**DB가 막는 규칙**

- **규칙당 날짜 1번** (`ux_recurring_run_date`) → 스케줄러가 두 번 돌아도 중복 생성 안 됨
- 묶음 번호 UNIQUE, 확정 시각 · 대수 스냅샷 필수 (대수 > 0)
- 적용한 날짜 예외는 복합 FK로 **같은 규칙 · 같은 날짜**의 예외만 가리킴

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `recurring_run_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `recurring_id` | bigint | ✓ |  | 어느 규칙의 회차인지 · → `recurring_shipments.recurring_id` |
| `service_date` | date | ✓ |  | 운행 날짜 (규칙당 날짜 1번) · 복합 FK `(source_exception_id, recurring_id, service_date)` → `recurring_shipment_exceptions` |
| `group_id` | uuid | ✓ |  | 그날 만든 요청 묶음 번호 (shipments.group_id와 같음) |
| `source_exception_id` | bigint |  |  | 생성 시 적용한 날짜 예외 · 복합 FK `(source_exception_id, recurring_id, service_date)` → `recurring_shipment_exceptions` |
| `planned_pickup_time` | time | ✓ |  | 생성 시 확정한 시각 스냅샷 (기본 규칙 + 날짜 예외 적용 결과) |
| `planned_vehicle_count` | int | ✓ |  | 생성 시 확정한 대수 스냅샷 (기본 규칙 + 날짜 예외 적용 결과) |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |

**인덱스**

- `(source_exception_id, recurring_id, service_date)`
- `(recurring_id, service_date) [unique, name: 'ux_recurring_run_date']`
- `group_id [unique, name: 'ux_recurring_run_group']`
- `(recurring_run_id, recurring_id, group_id) [unique, name: 'ux_recurring_run_link']`

**연결**

- 이 테이블 → `recurring_id` → `recurring_shipments.recurring_id`, `(source_exception_id, recurring_id, service_date)` → `recurring_shipment_exceptions.(exception_id, recurring_id, service_date)`
- 이 테이블을 가리키는 곳 ← `shipments`

<details><summary>CHECK 원문 (1개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_run_planned_count` | `planned_vehicle_count > 0` |

</details>

### recurring_shipment_exceptions

**정기 배송 날짜 예외** — 특정 날짜만 쉬기 · 추가 운행 · 시각 · 대수 변경

- **행이 생길 때**: 화주가 날짜 예외를 넣을 때
- **관련**: 수정_단순 5-2 / 2차 P5-3

**DB가 막는 규칙**

- 규칙당 날짜 1건 (`ux_recurring_exception_date`)
- 종류 `SKIP`(쉬기) / `EXTRA`(추가 운행) / `OVERRIDE`(변경)
- `SKIP`이면 시각 · 대수 없음, `OVERRIDE`면 둘 중 하나 이상, 대수 > 0

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `exception_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `recurring_id` | bigint | ✓ |  | 어느 규칙의 예외인지 · → `recurring_shipments.recurring_id` |
| `service_date` | date | ✓ |  | 예외를 적용할 날짜 |
| `exception_type` | varchar(20) | ✓ |  | SKIP / EXTRA / OVERRIDE |
| `pickup_time` | time |  |  | NULL이면 정기 규칙의 상차 시각 사용 |
| `vehicle_count` | int |  |  | NULL이면 정기 규칙의 차량 대수 사용 |
| `reason` | text |  |  | 예외 사유 |
| `created_by_user_id` | bigint |  |  | 예외를 넣은 사람 · → `users.user_id` |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |
| `updated_at` | timestamp |  |  | 마지막으로 고친 시각 |

**인덱스**

- `(recurring_id, service_date) [unique, name: 'ux_recurring_exception_date']`
- `(exception_id, recurring_id, service_date) [unique, name: 'ux_recurring_exception_link']`

**연결**

- 이 테이블 → `recurring_id` → `recurring_shipments.recurring_id`, `created_by_user_id` → `users.user_id`
- 이 테이블을 가리키는 곳 ← `recurring_shipment_runs`

<details><summary>CHECK 원문 (4개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_recurring_exception_type` | `exception_type IN ('SKIP', 'EXTRA', 'OVERRIDE')` |
| `chk_exception_vehicle_count` | `vehicle_count IS NULL OR vehicle_count > 0` |
| `chk_exception_skip` | `exception_type <> 'SKIP' OR (pickup_time IS NULL AND vehicle_count IS NULL)` |
| `chk_exception_override` | `exception_type <> 'OVERRIDE' OR pickup_time IS NOT NULL OR vehicle_count IS NOT NULL` |

</details>

### recurring_shipment_offers

**정기 배송 우선 기사 제안** — 정기 요청을 우선 기사에게 먼저 제안한 기록과 결과

- **행이 생길 때**: 우선 기사가 있는 정기 요청이 만들어질 때
- **관련**: 수정_단순 5-2 / 2차 P5-4

**DB가 막는 규칙**

- 상태 `PENDING` / `ACCEPTED` / `REJECTED` / `EXPIRED` / `CANCELLED`, 응답 기한 > 제안 시각
- 수락 · 거절이면 응답 시각 필수 (기한 안), 아니면 NULL. `PENDING`이 아니면 끝난 시각 필수, 만료는 기한 이후에 끝남
- `ACCEPTED` ⇔ 배차 연결 있음 (복합 FK로 같은 요청 · 같은 기사의 배차만)
- 같은 요청에 `PENDING` 제안 1건 (`ux_recurring_pending_offer`)

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `offer_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `shipment_id` | bigint | ✓ |  | 제안한 정기 요청 · → `shipments.shipment_id` |
| `driver_id` | bigint | ✓ |  | 제안받은 기사 · → `drivers.driver_id` |
| `offered_at` | timestamp | ✓ |  | 제안한 시각 |
| `expires_at` | timestamp | ✓ |  | 응답 기한 (제안 시각 이후) |
| `status` | varchar(20) | ✓ | `PENDING` | PENDING / ACCEPTED / REJECTED / EXPIRED / CANCELLED |
| `responded_at` | timestamp |  |  | 기사가 수락 · 거절한 시각 |
| `closed_at` | timestamp |  |  | 제안이 끝난 시각 (PENDING이 아니면 필수) |
| `shipment_assignment_id` | bigint |  |  | 수락으로 만든 배차 (ACCEPTED일 때만) · 복합 FK `(shipment_assignment_id, shipment_id, driver_id)` → `shipment_assignments` |
| `created_by_user_id` | bigint |  |  | 제안을 만든 사람 (스케줄러면 NULL) · → `users.user_id` |

**인덱스**

- `(shipment_id, driver_id, offered_at) [unique, name: 'ux_recurring_offer_attempt']`
- `(status, expires_at)`
- `(driver_id, status)`
- `(shipment_assignment_id, shipment_id, driver_id)`
- 부분 UNIQUE: `ux_recurring_pending_offer` — `(shipment_id)` WHERE `status = 'PENDING'`

**연결**

- 이 테이블 → `shipment_id` → `shipments.shipment_id`, `driver_id` → `drivers.driver_id`, `(shipment_assignment_id, shipment_id, driver_id)` → `shipment_assignments.(shipment_assignment_id, shipment_id, driver_id)`, `created_by_user_id` → `users.user_id`
- 이 테이블을 가리키는 곳 ← 없음

<details><summary>CHECK 원문 (6개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_offer_status` | `status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CANCELLED')` |
| `chk_offer_deadline` | `expires_at > offered_at` |
| `chk_offer_response` | `(status IN ('ACCEPTED', 'REJECTED') AND responded_at IS NOT NULL AND responded_at >= offered_at AND responded_at <= expires_at) OR (status NOT IN ('ACCEPTED', 'REJECTED') AND responded_at IS NULL)` |
| `chk_offer_closed` | `(status = 'PENDING' AND closed_at IS NULL) OR (status <> 'PENDING' AND closed_at IS NOT NULL AND closed_at >= offered_at)` |
| `chk_offer_expiry` | `status <> 'EXPIRED' OR closed_at >= expires_at` |
| `chk_offer_assignment` | `(status = 'ACCEPTED' AND shipment_assignment_id IS NOT NULL) OR (status <> 'ACCEPTED' AND shipment_assignment_id IS NULL)` |

</details>

---

## 9. 이력 · 정산 · 알림 · 평가

### shipment_status_histories

**운송 상태 변경 이력** — 요청 · 배차 상태가 누가 · 언제 · 무엇 → 무엇으로 바뀌었는지

- **행이 생길 때**: 상태가 바뀔 때마다 같은 트랜잭션에서 1행
- **관련**: 수정_단순 4-2 B1 / 2차 P0-5

**DB가 막는 규칙**

- 요청 이력이면 배차 번호 NULL, 배차 이력이면 필수 (`chk_history_target`)
- 사람이 바꿨으면 사용자 번호 필수, 시스템(스케줄러)이면 NULL (`chk_history_changed_by`)
- 상태 값은 요청 · 배차 테이블의 상태 목록과 같은 값만, 같은 상태로의 변경 불가
- `CANCELLED` · `REJECTED`로 바뀌면 사유 필수

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `history_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `target_type` | varchar(20) | ✓ |  | SHIPMENT(요청) / ASSIGNMENT(배차) |
| `shipment_id` | bigint | ✓ |  | 배차 이력도 요청 번호로 함께 조회 · → `shipments.shipment_id` |
| `shipment_assignment_id` | bigint |  |  | ASSIGNMENT일 때 필수, SHIPMENT일 때 NULL · 복합 FK `(shipment_assignment_id, shipment_id)` → `shipment_assignments` |
| `from_status` | varchar(30) |  |  | NULL = 처음 생성 |
| `to_status` | varchar(30) | ✓ |  | 바뀐 뒤 상태 |
| `changed_by_type` | varchar(20) | ✓ |  | USER(사람) / SYSTEM(스케줄러 · 자동 처리) |
| `changed_by_user_id` | bigint |  |  | USER일 때 필수, SYSTEM일 때 NULL · → `users.user_id` |
| `reason` | text |  |  | 취소 · 거절 사유 등 |
| `changed_at` | timestamp | ✓ |  | 바뀐 시각 |

**인덱스**

- `(shipment_id, changed_at)`
- `(shipment_assignment_id, changed_at)`

**연결**

- 이 테이블 → `shipment_id` → `shipments.shipment_id`, `(shipment_assignment_id, shipment_id)` → `shipment_assignments.(shipment_assignment_id, shipment_id)`, `changed_by_user_id` → `users.user_id`
- 이 테이블을 가리키는 곳 ← 없음

<details><summary>CHECK 원문 (7개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_history_target_type` | `target_type IN ('SHIPMENT', 'ASSIGNMENT')` |
| `chk_history_target` | `(target_type = 'SHIPMENT') = (shipment_assignment_id IS NULL)` |
| `chk_history_changed_by_type` | `changed_by_type IN ('USER', 'SYSTEM')` |
| `chk_history_changed_by` | `(changed_by_type = 'USER') = (changed_by_user_id IS NOT NULL)` |
| `chk_history_status_changed` | `from_status IS NULL OR from_status <> to_status` |
| `chk_history_status_values` | `(target_type = 'SHIPMENT' AND to_status IN ('REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'COMPLETED', 'CANCELLED') AND (from_status IS NULL OR from_status IN ('REQUESTED', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'COMPLETED', 'CANCELLED'))) OR (target_type = 'ASSIGNMENT' AND to_status IN ('PENDING', 'ACCEPTED', 'DEPARTED', 'PICKED_UP', 'DELIVERED', 'REJECTED', 'CANCELLED', 'COMPLETED') AND (from_status IS NULL OR from_status IN ('PENDING', 'ACCEPTED', 'DEPARTED', 'PICKED_UP', 'DELIVERED', 'REJECTED', 'CANCELLED', 'COMPLETED')))` |
| `chk_history_cancel_reason` | `to_status NOT IN ('CANCELLED', 'REJECTED') OR length(trim(coalesce(reason, ''))) > 0` |

</details>

### settlements

**정산** — 배차(트럭 1대) 1건의 운임 · 플랫폼 수수료 · 기사 지급액과 지급 상태

- **행이 생길 때**: 배차가 `COMPLETED`(화주 완료 확인)가 된 뒤 서버가 1건 생성
- **관련**: 수정_단순 4-2 B2 / 2차 P6-1

**DB가 막는 규칙**

- **배차 1건 = 정산 1건** (UNIQUE)
- **운임 = 수수료 + 기사 지급액** (`chk_settlement_sum`), 금액 ≥ 0, 수수료율 0~1
- 상태 `PENDING` → `CONFIRMED` → `PAID`, 분쟁이면 `ON_HOLD`, 취소면 `CANCELLED`
- 확정 · 지급 상태면 확정 시각 필수, `PAID` ⇔ 지급 시각, 지급 ≥ 확정
- 보류 · 취소는 사유 필수

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `settlement_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `shipment_assignment_id` | bigint | ✓ |  | UNIQUE · 배차 1건 = 정산 1건 · 복합 FK `(shipment_assignment_id, shipment_id, driver_id)` → `shipment_assignments` |
| `shipment_id` | bigint | ✓ |  | 요청 번호 · 복합 FK `(shipment_assignment_id, shipment_id, driver_id)` → `shipment_assignments` |
| `driver_id` | bigint | ✓ |  | 지급받는 기사 · 복합 FK `(shipment_assignment_id, shipment_id, driver_id)` → `shipment_assignments` |
| `payee_company_id` | bigint |  |  | 지급받는 사업체 (운송사 · 기사 개인사업체). NULL = 기사 개인에게 지급 · → `companies.company_id` |
| `fare_amount` | decimal(12,2) | ✓ |  | 이 트럭의 운임 (화주가 내는 금액) |
| `commission_rate` | decimal(5,4) | ✓ |  | 플랫폼 수수료율 (예: 0.0500 = 5%). 정산 당시 값을 저장 |
| `commission_amount` | decimal(12,2) | ✓ |  | 플랫폼 수수료 |
| `driver_payout_amount` | decimal(12,2) | ✓ |  | 기사 지급액 |
| `status` | varchar(20) | ✓ | `PENDING` | PENDING(정산 대기) / CONFIRMED(금액 확정) / PAID(지급 완료) / ON_HOLD(분쟁 보류) / CANCELLED |
| `confirmed_at` | timestamp |  |  | 금액 확정 시각 |
| `paid_at` | timestamp |  |  | 지급 시각 (확정 시각 이후) |
| `hold_reason` | text |  |  | 보류 사유 (ON_HOLD면 필수) |
| `cancel_reason` | text |  |  | 취소 사유 (CANCELLED면 필수) |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |
| `updated_at` | timestamp |  |  | 마지막으로 고친 시각 |

**인덱스**

- `(driver_id, status)`
- `(status, created_at)`
- `(shipment_assignment_id, shipment_id, driver_id)`

**연결**

- 이 테이블 → `(shipment_assignment_id, shipment_id, driver_id)` → `shipment_assignments.(shipment_assignment_id, shipment_id, driver_id)`, `payee_company_id` → `companies.company_id`
- 이 테이블을 가리키는 곳 ← 없음

<details><summary>CHECK 원문 (9개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_settlement_amounts` | `fare_amount >= 0 AND commission_amount >= 0 AND driver_payout_amount >= 0` |
| `chk_settlement_rate` | `commission_rate BETWEEN 0 AND 1` |
| `chk_settlement_sum` | `commission_amount + driver_payout_amount = fare_amount` |
| `chk_settlement_status` | `status IN ('PENDING', 'CONFIRMED', 'PAID', 'ON_HOLD', 'CANCELLED')` |
| `chk_settlement_confirmed` | `status NOT IN ('CONFIRMED', 'PAID') OR confirmed_at IS NOT NULL` |
| `chk_settlement_paid` | `(status = 'PAID') = (paid_at IS NOT NULL)` |
| `chk_settlement_paid_after_confirm` | `paid_at IS NULL OR paid_at >= confirmed_at` |
| `chk_settlement_hold_reason` | `status <> 'ON_HOLD' OR length(trim(coalesce(hold_reason, ''))) > 0` |
| `chk_settlement_cancel_reason` | `status <> 'CANCELLED' OR length(trim(coalesce(cancel_reason, ''))) > 0` |

</details>

### notifications

**알림함** — 회원별 알림 (지원 · 선정 · 상태 변경 · 정산 등)

- **행이 생길 때**: 각 기능이 알림을 보낼 때 (`NotificationService.send`)
- **관련**: 수정_단순 4-2 B4 / 2차 P0-6 · P6-2

**DB가 막는 규칙**

- 종류 10개만 (`chk_notification_type`)
- 제목 · 내용 빈 값 불가, 읽은 시각 ≥ 만든 시각
- `read_at` NULL = 안 읽음

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `notification_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `user_id` | bigint | ✓ |  | 받는 사람 · → `users.user_id` |
| `type` | varchar(40) | ✓ |  | APPLICATION_RECEIVED / APPLICATION_SELECTED / APPLICATION_REJECTED / ASSIGNMENT_CANCELLED / SHIPMENT_STATUS_CHANGED / RECURRING_OFFER / VERIFICATION_RESULT / LICENSE_EXPIRING / SETTLEMENT_PAID / NOTICE |
| `title` | varchar(100) | ✓ |  | 알림 제목 |
| `body` | text | ✓ |  | 알림 내용 |
| `shipment_id` | bigint |  |  | 관련 요청 (없으면 NULL) · → `shipments.shipment_id` |
| `read_at` | timestamp |  |  | NULL = 안 읽음 |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |

**인덱스**

- `(user_id, read_at, created_at)`

**연결**

- 이 테이블 → `user_id` → `users.user_id`, `shipment_id` → `shipments.shipment_id`
- 이 테이블을 가리키는 곳 ← 없음

<details><summary>CHECK 원문 (3개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_notification_type` | `type IN ('APPLICATION_RECEIVED', 'APPLICATION_SELECTED', 'APPLICATION_REJECTED', 'ASSIGNMENT_CANCELLED', 'SHIPMENT_STATUS_CHANGED', 'RECURRING_OFFER', 'VERIFICATION_RESULT', 'LICENSE_EXPIRING', 'SETTLEMENT_PAID', 'NOTICE')` |
| `chk_notification_text` | `length(trim(title)) > 0 AND length(trim(body)) > 0` |
| `chk_notification_read` | `read_at IS NULL OR read_at >= created_at` |

</details>

### ratings

**평가** — 완료된 배차에 대한 화주 ↔ 기사 상호 평가

- **행이 생길 때**: 배차 `COMPLETED` 후 당사자가 평가할 때
- **관련**: 수정_단순 4-2 B5 / 2차 P6-3

**DB가 막는 규칙**

- 배차 1건에 방향별 1번 (`ux_rating_once`): 화주 → 기사, 기사 → 화주
- 점수 1~5, 자기 자신 평가 불가
- 배차는 복합 FK로 같은 요청인지 확인

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `rating_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `shipment_assignment_id` | bigint | ✓ |  | 평가 대상 배차 · 복합 FK `(shipment_assignment_id, shipment_id)` → `shipment_assignments` |
| `shipment_id` | bigint | ✓ |  | 요청 번호 · 복합 FK `(shipment_assignment_id, shipment_id)` → `shipment_assignments` |
| `direction` | varchar(30) | ✓ |  | SHIPPER_TO_DRIVER / DRIVER_TO_SHIPPER |
| `rater_user_id` | bigint | ✓ |  | 평가한 사람 · → `users.user_id` |
| `rated_user_id` | bigint | ✓ |  | 평가받은 사람 · → `users.user_id` |
| `score` | smallint | ✓ |  | 1 ~ 5 |
| `comment` | text |  |  | 한 줄 평 (선택) |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |

**인덱스**

- `(shipment_assignment_id, direction) [unique, name: 'ux_rating_once']`
- `(rated_user_id, created_at)`

**연결**

- 이 테이블 → `(shipment_assignment_id, shipment_id)` → `shipment_assignments.(shipment_assignment_id, shipment_id)`, `rater_user_id` → `users.user_id`, `rated_user_id` → `users.user_id`
- 이 테이블을 가리키는 곳 ← 없음

<details><summary>CHECK 원문 (3개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_rating_direction` | `direction IN ('SHIPPER_TO_DRIVER', 'DRIVER_TO_SHIPPER')` |
| `chk_rating_score` | `score BETWEEN 1 AND 5` |
| `chk_rating_not_self` | `rater_user_id <> rated_user_id` |

</details>

### user_blocks

**차단** — 회원이 다른 회원을 차단한 기록

- **행이 생길 때**: 차단할 때 1행, 해제하면 `released_at` 기록
- **관련**: 수정_단순 4-2 B5 / 2차 P6-4

**DB가 막는 규칙**

- 자기 자신 차단 불가, 해제 ≥ 차단
- 같은 상대에 대한 진행 중 차단 1건 (`ux_user_block_active`)
- 사람 단위 (회사 전체 차단은 범위 밖)

| 칸 | 타입 | 필수 | 기본값 | 설명 |
|---|---|---|---|---|
| `block_id` | bigint | ✓ |  | 기본키 (자동 증가) |
| `blocker_user_id` | bigint | ✓ |  | 차단한 사람 · → `users.user_id` |
| `blocked_user_id` | bigint | ✓ |  | 차단당한 사람 · → `users.user_id` |
| `reason` | text |  |  | 차단 사유 (선택) |
| `created_at` | timestamp | ✓ |  | 행을 만든 시각 |
| `released_at` | timestamp |  |  | NULL = 차단 중 |

**인덱스**

- `(blocker_user_id, released_at)`
- `(blocked_user_id, released_at)`
- 부분 UNIQUE: `ux_user_block_active` — `(blocker_user_id, blocked_user_id)` WHERE `released_at IS NULL`

**연결**

- 이 테이블 → `blocker_user_id` → `users.user_id`, `blocked_user_id` → `users.user_id`
- 이 테이블을 가리키는 곳 ← 없음

<details><summary>CHECK 원문 (2개)</summary>

| 이름 | 조건 |
|---|---|
| `chk_block_not_self` | `blocker_user_id <> blocked_user_id` |
| `chk_block_period` | `released_at IS NULL OR released_at >= created_at` |

</details>

---

## 부분 UNIQUE 인덱스 모음

DBML은 `WHERE`가 붙은 인덱스를 표현하지 못해서 ver18에는 주석으로만 있습니다. **SQL을 만든 뒤 아래 기존 14개와 아래 신고·제재 절의 제재 부분 UNIQUE 1개를 꼭 붙여야** 규칙이 동작합니다 (2차_내용 P0-1).

| 이름 | 테이블 | 칸 | 조건 | 막는 것 |
|---|---|---|---|---|
| `ux_company_member_active` | `company_members` | `user_id, company_id` | `status IN ('PENDING', 'ACTIVE')` | 같은 회사에 진행 중 소속 중복 |
| `ux_driver_one_pending_application` | `driver_applications` | `driver_id` | `status = 'PENDING'` | 기사당 심사 중 신청서 2건 이상 |
| `ux_driver_one_approved_initial` | `driver_applications` | `driver_id` | `status = 'APPROVED' AND application_kind = 'INITIAL'` | 최초 승인 신청서 2건 이상 |
| `ux_application_one_active` | `shipment_applications` | `shipment_id, driver_id` | `status IN ('PENDING', 'SELECTED')` | 같은 요청에 같은 기사의 진행 중 지원서 중복 (2-2) |
| `ux_shipment_driver_slot` | `shipment_assignments` | `shipment_id, driver_id` | `status NOT IN ('REJECTED', 'CANCELLED')` | 같은 요청에 같은 기사 배차 중복 |
| `ux_shipment_vehicle_slot` | `shipment_assignments` | `shipment_id, vehicle_id` | `status NOT IN ('REJECTED', 'CANCELLED')` | 같은 요청에 같은 차량 배차 중복 |
| `ux_assignment_one_active_per_shipment` | `shipment_assignments` | `shipment_id` | `status NOT IN ('REJECTED', 'CANCELLED')` | 요청 1건(트럭 1대)에 진행 중 배차 2건 이상 |
| `ux_vehicle_one_active_assignment` | `vehicle_assignments` | `vehicle_id` | `ended_at IS NULL` | 차 1대를 기사 2명이 동시에 사용 (2-1) |
| `ux_assignment_pickup_execution` | `shipment_stop_executions` | `shipment_assignment_id` | `visit_role = 'PICKUP'` | 배차당 출발지 실행 기록 중복 |
| `ux_assignment_return_execution` | `shipment_stop_executions` | `shipment_assignment_id` | `visit_role = 'RETURN'` | 배차당 복귀 실행 기록 중복 |
| `ux_assignment_delivery_execution` | `shipment_stop_executions` | `shipment_assignment_id` | `visit_role = 'DELIVERY'` | 배차당 최종 도착지 실행 기록 중복 |
| `ux_assignment_stop_execution` | `shipment_stop_executions` | `shipment_assignment_id, stop_id` | `visit_role = 'STOP'` | 배차당 같은 경유지 실행 기록 중복 |
| `ux_recurring_pending_offer` | `recurring_shipment_offers` | `shipment_id` | `status = 'PENDING'` | 같은 요청에 대기 중 우선 제안 2건 이상 |
| `ux_user_block_active` | `user_blocks` | `blocker_user_id, blocked_user_id` | `released_at IS NULL` | 같은 상대에 대한 진행 중 차단 중복 |

```sql
CREATE UNIQUE INDEX ux_company_member_active ON company_members (user_id, company_id) WHERE status IN ('PENDING', 'ACTIVE');
CREATE UNIQUE INDEX ux_driver_one_pending_application ON driver_applications (driver_id) WHERE status = 'PENDING';
CREATE UNIQUE INDEX ux_driver_one_approved_initial ON driver_applications (driver_id) WHERE status = 'APPROVED' AND application_kind = 'INITIAL';
CREATE UNIQUE INDEX ux_application_one_active ON shipment_applications (shipment_id, driver_id) WHERE status IN ('PENDING', 'SELECTED');
CREATE UNIQUE INDEX ux_shipment_driver_slot ON shipment_assignments (shipment_id, driver_id) WHERE status NOT IN ('REJECTED', 'CANCELLED');
CREATE UNIQUE INDEX ux_shipment_vehicle_slot ON shipment_assignments (shipment_id, vehicle_id) WHERE status NOT IN ('REJECTED', 'CANCELLED');
CREATE UNIQUE INDEX ux_assignment_one_active_per_shipment ON shipment_assignments (shipment_id) WHERE status NOT IN ('REJECTED', 'CANCELLED');
CREATE UNIQUE INDEX ux_vehicle_one_active_assignment ON vehicle_assignments (vehicle_id) WHERE ended_at IS NULL;
CREATE UNIQUE INDEX ux_assignment_pickup_execution ON shipment_stop_executions (shipment_assignment_id) WHERE visit_role = 'PICKUP';
CREATE UNIQUE INDEX ux_assignment_return_execution ON shipment_stop_executions (shipment_assignment_id) WHERE visit_role = 'RETURN';
CREATE UNIQUE INDEX ux_assignment_delivery_execution ON shipment_stop_executions (shipment_assignment_id) WHERE visit_role = 'DELIVERY';
CREATE UNIQUE INDEX ux_assignment_stop_execution ON shipment_stop_executions (shipment_assignment_id, stop_id) WHERE visit_role = 'STOP';
CREATE UNIQUE INDEX ux_recurring_pending_offer ON recurring_shipment_offers (shipment_id) WHERE status = 'PENDING';
CREATE UNIQUE INDEX ux_user_block_active ON user_blocks (blocker_user_id, blocked_user_id) WHERE released_at IS NULL;
```


## 최신 신고·제재 구조

기존 ver18 SQL·DBML에 최신 첨부의 두 테이블을 통합했습니다. Docker와 테스트는 기존 파일명으로 29개 테이블을 생성합니다.
기존 ver19 준비본의 제약·인덱스·RLS 설정을 동일하게 유지하며, 기존 DB에는 초기화 SQL을 재실행하지 않습니다.

### reports

신고 기록: 12개 컬럼. 신고 사유 7종, 내용은 공백 제거 후 10자 이상, 자기 신고 금지.
상태는 RECEIVED / IN_REVIEW / ACTION_TAKEN / DISMISSED이며 처리 완료 시 관리자와 처리 시각이 필요합니다.

| 컬럼 | 타입 | 필수 | 기본값 |
|---|---|---|---|
| report_id | bigint identity | O | 자동 생성 |
| reporter_user_id | bigint | O | |
| reported_user_id | bigint | O | |
| shipment_id | bigint | O | |
| shipment_assignment_id | bigint | O | |
| reason_code | varchar(30) | O | |
| description | text | O | |
| status | varchar(20) | O | RECEIVED |
| admin_memo | text | | |
| handled_by_user_id | bigint | | |
| handled_at | timestamp | | |
| created_at | timestamp | O | |

신고자·대상자·처리자는 users를 참조하고, 배차+운송 복합 FK는 같은 운송의 배차임을 보장합니다.
신고자+배차 UNIQUE로 중복 신고를 막습니다. 상태+생성 시각, 신고 대상+생성 시각 인덱스가 있습니다.

### user_sanctions

제재 기록: 16개 컬럼. WARNING / SUSPENSION / BAN을 허용합니다.
SUSPENSION만 종료 시각이 필수이며 종료는 시작보다 늦어야 합니다. 철회 시각·처리자와 이의 제기 글·시각을 짝으로 검사합니다.

| 컬럼 | 타입 | 필수 |
|---|---|---|
| sanction_id | bigint identity | O |
| user_id | bigint | O |
| report_id | bigint | |
| sanction_type | varchar(20) | O |
| reason | text | O |
| starts_at | timestamp | O |
| ends_at | timestamp | |
| created_by_user_id | bigint | O |
| created_at | timestamp | O |
| revoked_at | timestamp | |
| revoked_by_user_id | bigint | |
| revoke_reason | text | |
| appeal_text | text | |
| appealed_at | timestamp | |
| appeal_reply | text | |
| appeal_replied_at | timestamp | |

대상·생성자·철회자는 users, 근거 신고는 reports를 참조합니다.
사용자+제재 종류+종료 시각 인덱스와 다음 부분 UNIQUE가 있습니다.

```sql
CREATE UNIQUE INDEX ux_sanction_active_ban ON public.user_sanctions (user_id)
WHERE sanction_type = 'BAN' AND revoked_at IS NULL;
```

두 테이블의 RLS는 켜져 있고 정책은 정의하지 않았습니다(기존 ver19 파일 설정 유지).
SQL·DBML의 기존 길이·정밀도와 상세 제약은 참고용 첨부에 모두 나타나는 정보가 아니며, 실제 DB 전체와의 일치는 별도 덤프 대조가 필요합니다.
