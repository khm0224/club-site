# 회원 인증(검증) 로드맵

> 기사 · 회사 화주가 가입 후 **본인인증 · 자격 인증**을 통과해야 핵심 기능(요청 수락 · 차량 등록 · 운송 요청 등록)을 쓸 수 있게 만드는 작업 계획입니다.
> 상태: **최종 계획 (아직 구현 전)** · 작성: 2026-11-04 · 작업 브랜치: `ver2` · 작업 DB: `ver2` 전용 Supabase
> **기준 DB 설계: [`db/화물_ver08.sql`](db/화물_ver08.sql)** · 설계 설명: [`db/README.md`](db/README.md)
>
> - 프론트 작업자(또는 프론트 담당 Claude)는 **6장 API 계약**과 **7장 프론트 작업**을 먼저 보세요.
> - 백엔드 구현자는 **3-5 꼭 지켜야 할 규칙**과 **4장 DB 반영 방법**을 먼저 보세요.

---

## 1. 배경과 범위

실제 플랫폼처럼 "면허 · 화물운송 자격 · 사업자 · 소속 운송사 · 차량이 진짜인지" 확인하는 절차를 넣습니다.
대학 프로젝트라 **실제 공공 API 대신 가상 기관 데이터**로 검증하고, DB 구조는 팀 설계 **ver08** 을 따릅니다.

작업을 세 덩어리로 나눕니다. **이 문서는 A 의 상세 계획**이고, B · C 는 목록만 있습니다.

| 구분 | 내용 | 언제 |
|---|---|---|
| **A. 인증 (이 문서)** | ver08 중 인증에 필요한 테이블만 반영 + 인증 API + 기능 잠금 | **지금** |
| B. ver08 나머지 전환 | 운송 요청 · 배차 구조를 ver08 로 (`shipments` 새 칸, 신청 → 선정 → 배차, 상태 값 이름 변경 등) | A 끝난 뒤 (9장) |
| C. 3차(앱) | 서류 사진 · OCR · 관리자 심사 · 변경/갱신 심사 · 계좌 확인 · 주선사 | 3차 프로젝트 |

### A 에서 하는 것 / 안 하는 것
| 이번(A) | 미룸 |
|---|---|
| 번호 직접 입력 → 서버가 가상 기관 데이터로 **자동 심사** (관리자 승인 없음) | 사람(관리자)이 보는 심사 → C |
| 가상 본인인증(휴대폰) → 실명 확보 | 서류 사진 업로드 (`verification_documents`) → C |
| 기사 인증 신청 기록 (`driver_applications`) | 승인 후 변경 · 갱신 신청 (`CHANGE`, `RENEWAL`) → C |
| 운송사 소속 (`company_members`) · 회사 차량 배정 (`vehicle_assignments`) | 운송사가 직접 소속 승인 · 차량 배정하는 화면 → C |
| 차량 인증 상태 (`vehicles.verification_status`) | 차량 검사 기록 (`vehicle_inspections`) → C |
| (선택) 국세청 사업자 상태조회 실제 API | 계좌 실명 확인 → C |

### 실제 공공 API를 쓰지 않는 이유
| 검증 | 실제 API 사용 가능 여부 (신청 전 재확인 필요) |
|---|---|
| 사업자 상태 (국세청) | 공공데이터포털 무료 API 있음 → **선택적으로 실제 연동 가능** |
| 운전면허 진위 (경찰청/도로교통공단) | 허가받은 사업자(렌터카 등)만 사용 → 불가 |
| 화물운송 자격 (교통안전공단) | 공개 API 확인 안 됨 → 불가로 간주 |
| 차량 용도 · 명의 (국토부) | 등록원부 조회 제한 → 불가 |
| 소속 · 위수탁 계약 (운송사/협회) | 공개 API 없음 → 불가 (실제 플랫폼은 운송사 승인 · 계약서 사진으로 확인) |
| 계좌 예금주 (은행) | 오픈뱅킹 이용기관 계약 / PG 가맹 필요 → 불가 |

---

## 2. 설계 원칙

1. **검증 판단은 서버(백엔드)에서만** 합니다. 프론트는 입력을 보내고 결과를 보여주기만 합니다.
2. **가상 기관 데이터는 DB 테이블이 아니라 백엔드 JSON 파일**(`backend/src/main/resources/mock/registry.json`)입니다.
   - 외부 기관 데이터의 대역이라 우리 DB에 넣지 않습니다. 서버 시작 시 한 번 읽어 메모리에 둡니다.
   - **우리 DB(ver08)에는 "심사를 통과한 결과"만** 들어갑니다. 예: 승인되면 운송사가 `companies` 행으로, 소속이 `company_members` 행으로 생김.
3. **검증기는 인터페이스로 분리**합니다. (`IdentityVerifier`, `LicenseVerifier`, `FreightCertVerifier`, `BusinessVerifier`, `CarrierVerifier`, `VehicleVerifier`)
   - 지금은 `Mock...` 구현만. 나중에 `NtsBusinessVerifier`(국세청) 같은 실제 구현으로 교체.
4. **심사는 시스템 자동**입니다. 가입하면 바로 로그인되고, 인증 신청 즉시 승인/거절됩니다. ver08 의 `reviewed_by_user_id` · `approved_by_user_id` · `verified_by_user_id` 가 `NULL` 이면 "시스템 자동 승인"이라는 뜻. 3차에 관리자 심사가 생기면 같은 칸에 관리자 ID 가 들어갑니다.
5. **가입과 인증 신청을 분리**합니다. `가입 → 로그인 → 본인인증 → 인증 신청 → 승인되면 기능 열림`
6. **DB 구조는 ver08 이 정답**입니다. 엔티티를 바꿀 때 칸 이름 · 값 이름을 ver08 과 똑같이 맞춥니다. (B 단계 전환 비용을 줄이기 위해)

---

## 3. 기사 유형과 전체 흐름

### 3-1. 기사 유형 ("본인 사업체" × "회사 소속" 조합)

영업용 화물차(노란 번호판)는 정부 **운송사업 허가**가 있어야 운행할 수 있습니다. 기사가 일하는 방식은 두 가지 질문으로 정해집니다.
- **본인 사업체(사업자등록)가 있나?** → `drivers.operates_independently`, `independent_business_company_id`
- **운송사에 소속돼 있나? 어떤 관계로?** → `company_members.affiliation_type` = `DIRECT`(직영 직원) / `JIIP`(지입 = 위·수탁)

그래서 ver08 에는 `driver_type` 같은 칸이 **없고**, 인증 신청의 `requested_type` 으로 조합을 표현합니다.

| 화면에 보일 이름 | 실제 의미 | `requested_type` | `affiliation_type` | 본인 사업자 | 소속 운송사 | 본인 명의 차 |
|---|---|---|---|---|---|---|
| **직영** | 운송사 직원. 회사 차를 운전 | `COMPANY` | `DIRECT` | ❌ | ✅ 직영 기사 명단 | ❌ |
| **지입** | 내 돈으로 산 차를 운송사 명의로 등록, 지입료 냄. 본인은 개인사업자 | `HYBRID` | `JIIP` | ✅ | ✅ 위·수탁 차주 명단 | ❌ |
| **개인** | 본인이 개인 운송사업 허가를 받아 본인 명의 노란 번호판으로 운행 | `INDIVIDUAL` | — | ✅ | ❌ | ✅ |
| **혼합** | 운송사 직영으로 일하면서 본인 개인 운송사업도 함 | `HYBRID` | `DIRECT` | ✅ | ✅ 직영 기사 명단 | ✅ |
| ~~사업자 없는 지입~~ | 지입 차주는 개인사업자여야 함 | `COMPANY` | `JIIP` | — | — | **400 거절** |

- 지입은 법률상 "**위·수탁**" 계약이라고 부릅니다. 운송사 = 위탁자, 기사 = 수탁 차주.
- **지입 차주는 사업자등록은 있지만 본인 운송사업 허가는 없습니다** (운송사 허가로 운행). 그래서 지입도 `operates_independently = true` 가 되지만, **본인 명의 차는 등록할 수 없습니다.** "본인 명의 차 가능" 은 `operates_independently = true` **이면서** 소속 관계가 `JIIP` 가 아닐 때(개인 · 혼합)입니다.
- 사용자에게는 위 표의 **화면 이름 4개**만 보여주고, `requested_type` · `affiliation_type` 변환은 서버가 내려주는 표(6-4 `workTypes`)를 그대로 씁니다.

### 3-2. 차량 명의 (`vehicles.owner_type`)

ver08 은 차를 **법적 명의 기준**으로 저장합니다.

| 차 종류 | `owner_type` | 소유자 칸 | 기사 연결 | 누가 쓸 수 있나 |
|---|---|---|---|---|
| 본인 명의 노란 번호판 | `USER` | `owner_user_id` = 기사 | 소유자 = 기사 | 개인 · 혼합 기사 본인 |
| 운송사 명의 **회사 차** (수탁 차주 없음) | `COMPANY` | `owner_company_id` = 운송사 | `vehicle_assignments` (현재 배정 1개) | 그 운송사 **직영(`DIRECT`)** 소속 기사 (직영 · 혼합) |
| 운송사 명의 **지입 차** (수탁 차주 있음) | `COMPANY` | `owner_company_id` = 운송사 | `vehicle_assignments` (현재 배정 1개) | **수탁 차주 본인**이면서 그 운송사 **`JIIP`** 소속 |

- 지금 코드는 모든 차를 `USER` 로 등록합니다. A 단계에서 운송사 명의 차는 `COMPANY` + 배정으로 바꿉니다. (7단계)
- 지입 차는 실제로는 기사 돈으로 산 차지만 **명의는 운송사**라서 `COMPANY` 가 맞습니다.

### 3-3. 흐름

```
[기사]
 가입(기존 API, 유형은 안 받음) → 바로 로그인 가능
   → ① 본인인증(가상 휴대폰 인증) ─ 실명 확보, users.phone_verified_at
   → ② 기사 인증 신청: 일하는 방식(직영/지입/개인/혼합) 선택 + 번호 입력
        면허        : 존재 · 정상 · 만료 전 · 이름 일치                (전원)
        화물 자격   : 존재 · 정상 · 이름 일치                         (전원)
        본인 사업자 : 계속사업자(정상) · 대표자 = 본인                 (지입 · 개인 · 혼합)
        소속 운송사 : 운송사 정상 영업 · 그 운송사 명단에 본인 이름    (직영 · 지입 · 혼합)
      → 서버 자동 심사 → driver_applications 1행 기록 (APPROVED / REJECTED)
      → APPROVED 면: 본인 사업체 companies 행 + 소속 company_members 행 (있으면 재사용) + drivers 승인
   → ③ 차량 등록(기존 API + 검증): 기사 승인 후만 가능
        공통 : 등록된 차 · 영업용(노란 번호판) · 입력한 차종/톤수 일치
        명의 : 본인 명의   → 개인 · 혼합만 → owner_type USER
               운송사 명의 → 그 운송사에 ACTIVE 소속
                             · 지입 차(수탁 차주 있음): 차주 = 본인 + 내 소속이 JIIP
                             · 회사 차(수탁 차주 없음): 내 소속이 DIRECT
                           → owner_type COMPANY + vehicle_assignments 생성
      → 통과하면 vehicles.verification_status = APPROVED
   → 요청 수락: 기사 APPROVED + 승인된 차(내 차 또는 나에게 배정된 차)

[회사 화주]
 가입(기존 API) → 로그인 → ① 본인인증 → ② 사업자 인증(개업일자 입력, 사업자번호는 가입 값 사용)
   → companies.verification_status = APPROVED → 운송 요청 등록 가능

[개인 화주]
 가입(기존 API) → 로그인 → ① 본인인증 → 끝 (본인인증 = 승인)
```

### 3-4. 유형별 필요 항목

| 항목 | 직영 | 지입 | 개인 | 혼합 |
|---|---|---|---|---|
| 본인인증 `IDENTITY` | ✅ | ✅ | ✅ | ✅ |
| 운전면허 `LICENSE` | ✅ | ✅ | ✅ | ✅ |
| 화물운송 종사자격 `FREIGHT_CERT` | ✅ | ✅ | ✅ | ✅ |
| 본인 사업자 `BUSINESS` | ❌ | ✅ | ✅ | ✅ |
| 소속 운송사 `CARRIER` | ✅ 직영 명단 | ✅ 위·수탁 명단 | ❌ | ✅ 직영 명단 |
| **등록 가능한 차** | 소속 운송사 회사 차 | 소속 운송사 지입 차 중 수탁 차주 = 본인 | 본인 명의 | 본인 명의 + 소속 운송사 회사 차 |

### 3-5. 꼭 지켜야 할 규칙 3가지

이 세 가지를 빼먹으면 "인증을 만들었는데 실제로는 아무나 통과"하거나 "정상 사용자가 막히는" 문제가 생깁니다.

#### ① 승인 안 된 차량으로는 요청을 수락할 수 없다
**문제 상황 (규칙이 없으면)**
1. 기사가 인증 전에(또는 이 기능이 생기기 전에) 자가용 차를 등록해 둠
2. 기사가 인증을 받아 `APPROVED`
3. 지금 코드의 `findSuitableVehicle` (`AcceptServiceImpl`) 은 **차종 · 톤수만** 봄 → 자가용 차로 수락 성공

**왜 "기사 승인"만으로는 부족한가**: 기사 인증은 **사람**, 차량 인증은 **차**를 확인합니다. 둘 다 통과해야 합니다.

**해결**
- `vehicles.verification_status` (기본 `NOT_APPROVED`) · `verified_at` 추가.
- 수락 · 요청 상세의 "맞는 차 찾기"는 **`verification_status = APPROVED` 인 차만**, 그리고 **내 명의 차 + 나에게 현재 배정된 차** 중에서 찾음.
- 기존 차는 지우지 않고 "미승인"으로 보여주고, `POST /api/vehicles/{vehicleId}/verify` 로 검증받게 함.

#### ② 가입 때 받은 정보와 인증 때 받는 정보가 겹칠 때
**문제 상황**: 가입 때 넣은 면허번호와 인증 때 넣은 번호가 다르면 어떤 게 인증된 번호인지 모름. 회사 사업자번호(`UNIQUE`)를 인증 때 바꾸면 다른 회사와 충돌해 DB 에러.

**규칙 — "신청서(`driver_applications`)는 입력 기록, `drivers` · `companies` 는 승인된 값"**
| 정보 | 가입 때 | 인증 때 | 규칙 |
|---|---|---|---|
| 기사 면허 · 만료일 · 화물 자격 | 면허만 받음 | 받음 (마지막 입력값 또는 가입 값을 **미리 채움**) | 신청서에 기록. **승인되면** `drivers` 에 반영 |
| 기사 본인 사업자 · 소속 운송사 번호 | 안 받음 | 받음 | 신청서의 `business_number_input` · `carrier_business_number_input` 에 원문 기록 (거절돼도 남음). 승인되면 `companies` · `company_members` 로 연결 |
| 회사 사업자번호 | 받음 | **안 받음** | 가입한 번호 그대로 검증. A 에서는 수정 불가 (번호 = 그 회사 자체) |
| 회사 대표자명 | 받음 | 선택 (고칠 수 있음) | 보내면 덮어쓰고 그 값으로 검증 |
| 회사 개업일자 | 안 받음 | 받음 | `companies.open_date` 에 저장 |
| 휴대폰 번호 | 받음 | 본인인증 때 입력 (가입 번호 미리 채움) | 인증 성공한 번호로 `users.phone` 갱신 + `phone_verified_at` 저장 |

#### ③ 기사 유형은 가입 때 받지 않고 인증 신청 때 정한다
**문제 상황 (지금 코드)**: 유형을 가입 때만 고를 수 있어서, 실수로 잘못 고르면 필요한 입력칸이 안 나와 영원히 거절됨.

**해결**: ver08 에는 `drivers.driver_type` 이 없으므로 **가입에서 유형 선택을 없애고**, 인증 신청 때 일하는 방식을 고릅니다. 거절되면 다른 방식으로 다시 신청할 수 있습니다.
- 승인 **후** 방식 변경 · 운송사 이직은 A 에서 막습니다 (409). ver08 의 `application_kind = CHANGE` 로 C 단계에서 지원.

---

## 4. ver08 반영 방법 (A 단계 범위)

### 4-1. A 에서 쓰는 ver08 테이블 · 칸
| 테이블 | A 에서 반영 | B 로 미룸 |
|---|---|---|
| `users` | `phone_verified_at` | `is_driver` · `is_requester` · `is_platform_admin` (지금은 `user_type` 유지), 이메일 `lower()` UNIQUE |
| `drivers` | `freight_certificate_number`, `operates_independently`, `independent_business_company_id`, `verification_status`, `verified_at`, `verified_by_user_id` / **`driver_type` 삭제** | `created_at` · `updated_at` |
| `companies` | `open_date`, `verification_status`, `verified_at`, `verified_by_user_id`, `verification_rejection_reason` | `business_type`, `is_shipper` · `is_carrier` (지금은 `company_type` = `SHIPPER` / `CARRIER` 로 대신) |
| `company_members` | `affiliation_type`, `requested_at`, `approved_by_user_id`, `approved_at`, `rejection_reason`, 상태 `PENDING` · `REJECTED` 추가, **부분 UNIQUE** | `company_member_roles` (지금은 `member_role` 칸에 `DRIVER` 추가로 대신) |
| `driver_applications` | **새 테이블** 전체 + 부분 UNIQUE 2개 | — |
| `vehicles` | `verification_status`, `verified_at`, `verified_by_user_id` | `cargo_*_cm`, `has_lift`, 차종 값 이름 변경 (`WING` → `WING_BODY` 등) |
| `vehicle_assignments` | **새 테이블** 전체 + 부분 UNIQUE | — |
| `dispatches` (현재 코드) | ver08 `shipment_assignments` 와 같은 보호: 요청당 진행 중 배차 1개 부분 UNIQUE | 테이블 자체를 `shipment_applications` + `shipment_assignments` 로 교체 |
| `shipments`, `shipment_applications`, `shipment_assignments`, `vehicle_inspections`, `verification_documents`, `company_member_roles` | — | B / C |

### 4-2. 왜 ver08 SQL 을 통째로 실행하지 않나
지금 코드는 `ddl-auto=update` 로 **엔티티를 보고 테이블을 만듭니다.** ver08 전체를 실행하면 코드와 안 맞는 칸(예: `shipments.request_type NOT NULL`)이 생겨 **운송 요청 등록 · 회원가입이 바로 실패**하고, 엔티티에만 있는 칸(`users.user_type`)은 서버가 다시 추가해 **옛 구조와 새 구조가 섞입니다.**
→ **엔티티를 ver08 에 맞게 고치고(테이블은 JPA 가 만듦) → JPA 가 못 만드는 것만 SQL 로 직접 실행**합니다.

### 4-3. JPA 가 못 해서 직접 실행할 SQL (3단계 끝에 Supabase SQL Editor 에서)

**실행 순서**: 3단계 엔티티 수정 → 서버 한 번 켜기 (새 칸 · 새 테이블 생성) → 서버 끄기 → **아래 SQL 을 (0) 부터 차례로** → 서버 다시 켜기
> **실제로 실행할 파일: [`db/ver08_A단계_적용.sql`](db/ver08_A단계_적용.sql)** — 아래와 같은 내용을 여러 번 실행해도 안전하게 만든 것 (제약 이름을 직접 찾을 필요 없음). 아래 블록은 설명용입니다.

```sql
-- (0) Hibernate 가 enum 칸에 자동으로 붙인 CHECK 교체
--     Hibernate 6 부터 @Enumerated(STRING) 칸은 테이블을 만들 때
--     "그때 enum 에 있던 값만 허용" CHECK 가 자동으로 붙음. ddl-auto=update 는 이 CHECK 를 고치지 않음.
--     A 에서 값을 추가하는 enum: MemberStatus(+PENDING, REJECTED), MemberRole(+DRIVER) → 둘 다 company_members
--     이걸 안 하면 소속(member_role = DRIVER) 저장 시 "violates check constraint" 에러
SELECT conname, pg_get_constraintdef(oid)
  FROM pg_constraint
 WHERE conrelid = 'company_members'::regclass AND contype = 'c';
-- 위 결과에서 status · member_role 에 대한 CHECK 이름 확인 (보통 아래 이름. 다르면 바꿔서 실행)
ALTER TABLE company_members DROP CONSTRAINT IF EXISTS company_members_status_check;
ALTER TABLE company_members DROP CONSTRAINT IF EXISTS company_members_member_role_check;
ALTER TABLE company_members ADD CONSTRAINT chk_company_member_status
  CHECK (status IN ('PENDING', 'ACTIVE', 'REJECTED', 'LEFT'));
ALTER TABLE company_members ADD CONSTRAINT chk_company_member_member_role
  CHECK (member_role IN ('OWNER', 'MANAGER', 'DRIVER'));

-- (1) 엔티티에서 뺀 칸 삭제. ddl-auto=update 는 칸을 지우지 않아서,
--     NOT NULL 인 driver_type 이 남아 있으면 기사 가입 INSERT 가 실패함
ALTER TABLE drivers DROP COLUMN IF EXISTS driver_type;

-- (2) company_members 의 전체 UNIQUE 제거 → 진행 중 · 활성 소속만 UNIQUE (퇴사 후 재입사 가능)
--     제약 이름은 Hibernate 가 자동으로 지어서 먼저 확인
SELECT conname FROM pg_constraint
 WHERE conrelid = 'company_members'::regclass AND contype = 'u';
ALTER TABLE company_members DROP CONSTRAINT <위에서_나온_이름>;
CREATE UNIQUE INDEX ux_company_member_active
  ON company_members (user_id, company_id) WHERE status IN ('PENDING', 'ACTIVE');

-- (3) 기사당 심사 중 신청 1개 · 승인된 최초 신청 1개
CREATE UNIQUE INDEX ux_driver_one_pending_application
  ON driver_applications (driver_id) WHERE status = 'PENDING';
CREATE UNIQUE INDEX ux_driver_one_approved_initial
  ON driver_applications (driver_id) WHERE status = 'APPROVED' AND application_kind = 'INITIAL';

-- (4) 차량 1대 = 현재 배정 1명
CREATE UNIQUE INDEX ux_vehicle_one_active_assignment
  ON vehicle_assignments (vehicle_id) WHERE ended_at IS NULL;

-- (5) 요청 1건 = 진행 중 배차 1개 (ver08 shipment_assignments 규칙을 지금 dispatches 에 적용)
CREATE UNIQUE INDEX ux_dispatch_one_active_per_shipment
  ON dispatches (shipment_id) WHERE status <> 'CANCELED';

-- (6) CHECK 제약 — A 에서 실행할 것은 아래가 전부 (ver08 파일에서 골라 옮긴 것)
--     상태 · 종류 값 CHECK (verification_status, application_kind 등)는 (0) 처럼 Hibernate 가 자동으로 만들므로 생략
-- drivers: 본인 사업체 여부와 연결 칸이 맞아야 함
ALTER TABLE drivers ADD CONSTRAINT chk_driver_business CHECK (
  (operates_independently = false AND independent_business_company_id IS NULL) OR
  (operates_independently = true  AND independent_business_company_id IS NOT NULL));

-- companies: 승인된 회사는 거절 사유가 비어 있어야 함
ALTER TABLE companies ADD CONSTRAINT chk_company_verification_reason CHECK (
  verification_status <> 'APPROVED' OR verification_rejection_reason IS NULL);

-- driver_applications: 유형별 연결 · 소속 관계 · 지입 조합 · 면허 · 제출 시각
ALTER TABLE driver_applications ADD CONSTRAINT chk_driver_application_type CHECK (
  status NOT IN ('PENDING', 'APPROVED') OR
  (requested_type = 'INDIVIDUAL' AND independent_business_company_id IS NOT NULL AND company_member_id IS NULL) OR
  (requested_type = 'COMPANY'    AND independent_business_company_id IS NULL     AND company_member_id IS NOT NULL) OR
  (requested_type = 'HYBRID'     AND independent_business_company_id IS NOT NULL AND company_member_id IS NOT NULL));
ALTER TABLE driver_applications ADD CONSTRAINT chk_driver_application_affiliation CHECK (
  (requested_type = 'INDIVIDUAL' AND requested_affiliation_type IS NULL) OR
  (requested_type IN ('COMPANY', 'HYBRID') AND
    (requested_affiliation_type IN ('DIRECT', 'JIIP') OR
     (status IN ('DRAFT', 'WITHDRAWN') AND requested_affiliation_type IS NULL))));
ALTER TABLE driver_applications ADD CONSTRAINT chk_driver_application_jiip CHECK (
  NOT (requested_type = 'COMPANY' AND requested_affiliation_type = 'JIIP'));
ALTER TABLE driver_applications ADD CONSTRAINT chk_driver_application_license CHECK (
  status NOT IN ('PENDING', 'APPROVED') OR license_number IS NOT NULL);
ALTER TABLE driver_applications ADD CONSTRAINT chk_driver_application_submission CHECK (
  status IN ('DRAFT', 'WITHDRAWN') OR submitted_at IS NOT NULL);

-- vehicles: 명의 칸 · 톤수만 (차종 · 운행 상태 CHECK 는 실행하지 않음 — 아래 설명)
ALTER TABLE vehicles ADD CONSTRAINT chk_vehicle_owner CHECK (
  (owner_type = 'USER'    AND owner_user_id IS NOT NULL    AND owner_company_id IS NULL) OR
  (owner_type = 'COMPANY' AND owner_company_id IS NOT NULL AND owner_user_id IS NULL));
ALTER TABLE vehicles ADD CONSTRAINT chk_vehicle_tonnage CHECK (tonnage > 0);

-- 기간: 끝난 시각 >= 시작 시각
ALTER TABLE company_members ADD CONSTRAINT chk_company_member_period CHECK (
  left_at IS NULL OR joined_at IS NULL OR left_at >= joined_at);
ALTER TABLE vehicle_assignments ADD CONSTRAINT chk_vehicle_assignment_period CHECK (
  ended_at IS NULL OR ended_at >= assigned_at);
```

**ver08 에 있지만 A 에서 실행하면 안 되는 CHECK**
| CHECK | 이유 |
|---|---|
| `chk_vehicle_type` | ver08 은 `WING_BODY` 등, 지금 코드는 `WING` → 기존 차 때문에 실패하거나 이후 차량 등록이 막힘 (B 에서 값 이름 바꿀 때) |
| `chk_vehicle_status` | ver08 은 `INACTIVE`, 지금 코드는 `RETIRED` (B) |
| `companies` 의 `business_type` · `status`, `users` · `shipments` 의 CHECK | 해당 칸이 아직 없거나 값이 다름 (B) |

**주의**
- 이 SQL 은 **DB 마다 한 번씩** 실행해야 합니다. 나중에 공용 DB 에 합칠 때도 같은 SQL 을 실행 (팀 공지 필수).
- 기존 행이 규칙을 어기면 `ADD CONSTRAINT` · `CREATE UNIQUE INDEX` 가 실패합니다. 실패하면 먼저 확인:
  - (5) 중복 배차: `SELECT shipment_id, COUNT(*) FROM dispatches WHERE status <> 'CANCELED' GROUP BY 1 HAVING COUNT(*) > 1;`
  - `chk_vehicle_owner`: `SELECT vehicle_id, owner_type, owner_user_id, owner_company_id FROM vehicles;`

### 4-4. 기존 행이 있는 테이블에 NOT NULL 칸을 추가할 때
`ver2` DB 에는 이미 테이블 · 테스트 행이 있습니다. **기본값 없는 NOT NULL 칸**을 추가하면 PostgreSQL 이 거부해 **서버가 안 켜집니다.**
→ 아래 칸은 엔티티에 Hibernate 의 `@ColumnDefault` 로 DB 기본값을 같이 적습니다. (기존 행은 이 값으로 채워짐)

| 엔티티 · 칸 | 기본값 |
|---|---|
| `Driver.verificationStatus` | `'NOT_APPROVED'` |
| `Driver.operatesIndependently` | `false` |
| `Company.verificationStatus` | `'NOT_APPROVED'` |
| `Vehicle.verificationStatus` | `'NOT_APPROVED'` |
| `CompanyMember.requestedAt` | `now()` (회사 화주 가입 때 생긴 OWNER 소속 행이 이미 있음) |

```java
import org.hibernate.annotations.ColumnDefault;

@Enumerated(EnumType.STRING)
@ColumnDefault("'NOT_APPROVED'")          // 문자열은 작은따옴표까지 적어야 함
@Column(nullable = false, length = 20)
private VerificationStatus verificationStatus = VerificationStatus.NOT_APPROVED;

@ColumnDefault("false")
@Column(nullable = false)
private boolean operatesIndependently;

@ColumnDefault("now()")
@Column(nullable = false)
private LocalDateTime requestedAt;        // CompanyMember. 생성 메서드에서 LocalDateTime.now() 로 채움
```
- `columnDefinition` 으로 타입을 통째로 적는 방법도 있지만, `@ColumnDefault` 가 타입 · 길이를 Hibernate 에 맡겨서 덜 틀립니다.
- 새 테이블(`driver_applications`, `vehicle_assignments`)은 행이 없으므로 기본값이 없어도 됩니다.

---

## 5. 단계별 계획 (A: 인증)

각 단계가 끝날 때마다 **커밋 + Postman 확인**. 6장 API 계약만 먼저 합의하면 백엔드(2~8단계)와 프론트(9단계)를 동시에 진행할 수 있습니다.

| 단계 | 내용 | DB 변경 | 규모 (대략) |
|---|---|---|---|
| 0 | 팀 결정 | — | 회의 |
| 1 | ver08 SQL 확정 | — | 검토만 |
| 2 | 가상 기관 데이터 + 검증기 + 단위 테스트 | 없음 | 새 파일 10개 안팎 |
| 3 | 엔티티를 ver08 에 맞춤 + 직접 실행 SQL | **있음** | 엔티티 5 + 새 엔티티 2 + 새 enum 5 + enum 수정 2 |
| 4 | 본인인증 API | 없음 (3단계 칸 사용) | 작음 |
| 5 | 기사 인증 신청 API | 없음 | **가장 큼** |
| 6 | 회사 화주 가입 변경 + 회사 인증 API | 없음 | 작음~중간 |
| 7 | 차량 등록 · 검증 · 배정 + 수락 로직 | 없음 | 중간 |
| 8 | 기능 잠금 | 없음 | 작음 |
| 9 | 프론트 화면 | — | 중간 |
| 10 | 선택 | — | — |

### 0단계 · 팀 결정 (코드 전)
| 결정할 것 | 추천안 |
|---|---|
| ver08 을 다음 DB 설계로 확정하나 | 확정 (1단계에서 팀 검토) |
| A 범위 | 4-1 표대로 (인증에 필요한 테이블만) |
| 기사 유형 | 3-1 표 (직영 / 지입 / 개인 / 혼합) |
| 심사 방식 | 시스템 자동 (관리자 심사는 C) |
| 운송사 소속 승인 | 가상 데이터의 운송사 명단으로 자동 승인 (운송사 화면은 C) |
| 화주 범위 | 개인 = 본인인증만, 회사 = 사업자 인증까지, 주선사 = C |
| 이미 가입된 계정 | 다음 로그인부터 인증 요구 |
| 국세청 실제 API | A 끝나고 시간 남으면 |

### 1단계 · ver08 SQL 확정
- [`db/README.md`](db/README.md) 로 설계를 설명하고 [`db/화물_ver08.sql`](db/화물_ver08.sql) 을 팀이 검토.
- 특히 결정이 필요한 것: 운송 요청 신청을 철회한 기사의 재신청 허용 (`ux_shipment_application_active`), 견적 단계(`QUOTING`)용 `shipment_applications.proposed_fare` (둘 다 "허용 · 추가" 로 작성해 둠).
- 완료 기준: 팀이 ver08 을 기준 설계로 합의.

### 2단계 · 가상 기관 데이터 + 검증기 (백엔드) — DB 변경 없음
- `resources/mock/registry.json` 작성 (10장 구조). 정상 + 실패 케이스 포함:
  정지 · 만료 면허 / 이름 불일치 / 폐업 사업자 / 명단에 없음 / 자가용 차량 / 명의 · 수탁 차주 불일치 차량.
- 사업자번호는 **화주 회사와 운송사 · 기사 본인 사업체가 겹치지 않게** 만듭니다 (8장 "회사 가입 충돌").
- registry 로더 + 검증기 인터페이스 + Mock 구현. 각 검증기는 `통과/실패 + 사유` 를 돌려줌.
- **형식 검사**: 사업자번호 10자리 검증번호(체크섬), 면허번호 형식, 차량번호 형식.
- **단위 테스트** (DB 불필요, `FeeCalculatorTest` 처럼): 유형 4개 × 정상/실패 + 차량 명의 규칙(3-2 표).
- 완료 기준: 테스트 통과.

### 3단계 · 엔티티를 ver08 에 맞춤 (백엔드) — ⚠️ DB 변경
**바꿀 엔티티** (칸 이름 · 값 이름은 ver08 그대로)
- 필드 이름은 **ver08 칸 이름의 camelCase** 로 짓습니다. Hibernate 가 `requestedAffiliationType` → `requested_affiliation_type` 처럼 바꿔서 칸을 만들기 때문에, 이름이 다르면 4-3 의 CHECK SQL 이 "칸이 없음" 으로 실패합니다.
- 기존 행이 있는 테이블의 NOT NULL 칸은 **4-4 의 `@ColumnDefault`** 를 꼭 붙입니다.

| 엔티티 | 변경 |
|---|---|
| `User` | `phoneVerifiedAt` 추가, `verifyPhone(phone)` · `isPhoneVerified()` |
| `Driver` | `driverType` **삭제**. `freightCertificateNumber`, `operatesIndependently`, `independentBusinessCompany`(→`Company`), `verificationStatus`, `verifiedAt`, `verifiedByUser`(→`User`, null = 시스템) 추가. 승인 메서드 `approve(...)` |
| `Company` | `openDate`, `verificationStatus`, `verifiedAt`, `verifiedByUser`, `verificationRejectionReason` 추가. `approve(verifiedCompanyName)` (상태 `APPROVED` + `verifiedAt` 기록 + **거절 사유 `null` 로 비움** + 회사명을 registry 이름으로 맞춤) · `clearContact()` (`phone` · `address` 를 `null` 로, 6단계 8번) · `reject(reason)` (상태 `NOT_APPROVED` 유지 + 사유 저장) · `applyVerificationInput(openDate, representativeName)` · 기사 인증용 생성 메서드 `ofVerifiedCarrier(companyName, businessNumber, representativeName, openDate)` (registry 의 `name` · `number` · `owner` · `openDate` 를 받음. `CARRIER` + `APPROVED` + `verifiedAt`) |
| `CompanyMember` | `@UniqueConstraint` **삭제** (부분 UNIQUE 로 대체). `affiliationType`, `requestedAt`(기본값 `now()`), `approvedByUser`, `approvedAt`, `rejectionReason` 추가. 생성 메서드 `driverAffiliation(user, company, affiliationType)` (시스템 승인 → `ACTIVE`, `member_role = DRIVER`). 기존 `owner(...)` 에도 `requestedAt` 채우기. `leave()` (`LEFT` + `left_at` = 지금, 6단계 8번) |
| `Vehicle` | `verificationStatus`, `verifiedAt`, `verifiedByUser` 추가. `ofCompany(company, ...)` 생성 메서드 추가. `approve()`. 명의 변경 `changeOwnerToUser(user)` · `changeOwnerToCompany(company)` — `owner_type` 과 두 소유자 칸을 **항상 같이** 바꿈 (하나만 바꾸면 `chk_vehicle_owner` 위반). 제원 변경 `changeSpec(vehicleType, tonnage)` (인수할 때 registry 와 일치한 값으로) |
| **새** `DriverApplication` | ver08 `driver_applications` 그대로 |
| **새** `VehicleAssignment` | ver08 `vehicle_assignments` 그대로 (`vehicle`, `driver`, `companyMember`, `assignedAt`, `endedAt`). `end()` |

**enum**
| enum | 값 | 비고 |
|---|---|---|
| **새** `VerificationStatus` | `NOT_APPROVED`, `APPROVED`, `SUSPENDED` | drivers · companies · vehicles 공통 |
| **새** `RequestedType` | `INDIVIDUAL`, `COMPANY`, `HYBRID` | |
| **새** `AffiliationType` | `DIRECT`, `JIIP` | |
| **새** `ApplicationKind` | `INITIAL`, `CHANGE`, `RENEWAL` | A 는 `INITIAL` 만 사용 |
| **새** `ApplicationStatus` | `DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `WITHDRAWN` | A 는 `APPROVED` · `REJECTED` 만 사용 (자동 심사) |
| `MemberStatus` | `PENDING`, `REJECTED` 추가 | |
| `MemberRole` | `DRIVER` 추가 | B 에서 `company_member_roles` 로 이동 |
| `DriverType` | **삭제** | |

**같이 고칠 곳**
- `driverType` 삭제 영향
  - `DriverSignupRequest` 의 `driverType` 칸 삭제, `AuthServiceImpl.signupDriver` 에서 사용 부분 삭제.
  - 프론트가 아직 `driverType` 을 보내도 Spring 은 모르는 칸을 무시하므로 **에러 안 남**.
  - `UserResponse.DriverInfo` 의 `driverType` 삭제 → 대신 `verificationStatus` 등 (6-6).
- `GlobalExceptionHandler` 에 `DataIntegrityViolationException` 처리 추가 (5단계 1번, 7단계). 지금은 이 예외가 마지막 `Exception` 처리로 가서 500 이 됩니다.
  - 이 예외는 **UNIQUE 중복뿐 아니라 CHECK · NOT NULL · 외래키 위반에서도** 납니다. 전부 409 로 바꾸면 코드 실수로 CHECK 에 걸린 것까지 "동시 처리" 로 보여서 버그를 놓칩니다.
  - 그래서 **원인 SQL 에러 코드가 `23505`(UNIQUE 위반)일 때만 409**, 나머지는 지금처럼 로그 + 500.
  ```java
  import java.sql.SQLException;
  import org.springframework.dao.DataIntegrityViolationException;

  @ExceptionHandler(DataIntegrityViolationException.class)
  public ResponseEntity<ApiResponse<Void>> handleDataIntegrity(DataIntegrityViolationException e) {
      if (isUniqueViolation(e)) {
          return ResponseEntity.status(HttpStatus.CONFLICT)
                  .body(ApiResponse.fail("동시에 같은 처리가 진행되었습니다. 잠시 후 다시 시도해 주세요."));
      }
      log.error("DB 제약 위반", e);   // CHECK · NOT NULL · 외래키 = 코드 버그. 로그로 찾기
      return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(ApiResponse.fail("서버 오류가 발생했습니다."));
  }

  /** 예외 원인을 따라가며 PostgreSQL UNIQUE 위반(SQLState 23505)인지 확인 */
  private static boolean isUniqueViolation(Throwable e) {
      for (Throwable t = e; t != null; t = t.getCause()) {
          if (t instanceof SQLException sql && "23505".equals(sql.getSQLState())) {
              return true;
          }
      }
      return false;
  }
  ```

**마지막에**: 서버를 켜서 테이블 생성 확인 → 서버 끄기 → **4-3 SQL 을 (0) 부터 실행** → 다시 켜서 확인.
- 완료 기준: 서버 정상 기동, Supabase Table Editor 에 새 칸 · 새 테이블 확인, 기사 · 회사 가입이 그대로 동작, 4-3 (0) 의 조회 결과에 `DRIVER` · `PENDING` 이 포함된 CHECK 만 남아 있음.

### 4단계 · 가상 본인인증 (백엔드)
- 휴대폰 번호 입력 → 인증번호 발급(시연용이라 문자 대신 **응답에 번호를 담아 화면에 표시**) → 확인.
- 확인되면 registry 실명과 `users.name` 비교(공백 제거) → 일치 시 `users.verifyPhone(phone)`.
- 인증번호는 서버 메모리에 3분 보관 (DB 저장 안 함).

### 5단계 · 기사 인증 신청 (백엔드) — 가장 큰 단계
`POST /api/verifications/driver` 처리 순서 (**한 트랜잭션**, `@Transactional`):
1. **기사 행 잠금**: `DriverRepository` 에 잠금 조회를 추가해서 맨 처음 호출
   ```java
   @Lock(LockModeType.PESSIMISTIC_WRITE)
   @Query("select d from Driver d where d.user.userId = :userId")
   Optional<Driver> findByUserIdForUpdate(@Param("userId") Long userId);
   ```
   - 막아 주는 것: **같은 기사**가 신청 버튼을 빠르게 두 번 누른 경우. 두 번째 요청은 첫 번째가 끝날 때까지 기다렸다가 2번에서 409 로 끝납니다.
   - 못 막는 것: **서로 다른 기사**가 같은 운송사로 동시에 처음 승인되는 경우. 둘 다 그 운송사 `companies` 행을 만들려다 한쪽이 사업자번호 UNIQUE 에 걸립니다. PostgreSQL 은 에러가 난 트랜잭션을 이어서 쓸 수 없으므로 그 자리에서 다시 조회할 수 없고, 3단계에서 추가한 "UNIQUE 위반(`23505`) → 409" 처리로 끝냅니다. 사용자가 다시 신청하면 이번엔 행이 있어서 재사용됩니다.
2. 본인인증 안 했으면 400 / 이미 `APPROVED` 면 409
3. 일하는 방식 → `requestedType` + `affiliationType` 조합 검사 (DB CHECK 와 같은 규칙. 어기면 저장 때 500 이 나므로 먼저 400 으로 거절)
   - `INDIVIDUAL` 인데 `affiliationType` 이 있음 → 400 `"개인 방식은 소속 관계를 선택하지 않습니다."`
   - `COMPANY` · `HYBRID` 인데 `affiliationType` 이 없음 → 400 `"소속 관계(직영 / 지입)를 선택해 주세요."`
   - `COMPANY` + `JIIP` → 400 `"지입 기사는 본인 사업자번호가 필요합니다."`
4. 방식별 필수값 검사 (3-4 표) → 빠지면 400
5. **필요한 검증기만** 차례로 호출 → 항목별 결과 목록
   - `BUSINESS`: registry 에서 정상 · 대표자 = 본인 실명 · **다른 계정이 이미 쓰는 번호가 아님** — 우리 `companies` 에 같은 번호 행이 있고, 그 행이 다른 기사의 본인 사업체(`drivers.independent_business_company_id`)이거나, **인증된(`APPROVED`)** 회사인데 다른 사람이 `ACTIVE` 소속돼 있으면 실패
     - 인증 전(`NOT_APPROVED`) 회사 행의 소속은 따지지 않습니다. 누가 그 번호로 잘못 가입해 둔 화주 행 때문에 진짜 사업자(registry 대표자 = 본인)가 막히지 않게 하려는 것입니다 (6단계와 같은 원칙). 이때도 그 행은 바꾸지 않고 연결만 합니다 (6번).
   - `CARRIER`: registry 운송사 정상 · 방식에 맞는 명단(직영 / 위·수탁)에 본인 이름
   - `LICENSE` · `FREIGHT_CERT`: 다른 `APPROVED` 기사가 쓰는 번호면 실패
6. **APPROVED 일 때만 — 신청서 저장보다 먼저**:
   - 본인 사업자: `companies` 에 그 번호 행이 있으면 **그 행을 그대로 사용**, 없으면 registry 값으로 생성 (`Company.ofVerifiedCarrier` → `company_name` · `business_number` · `representative_name` · `open_date` 를 registry 의 `name` · `number` · `owner` · `openDate` 로, `company_type = CARRIER`, `verification_status = APPROVED`, `verified_at`) → `drivers.operates_independently = true`, `independent_business_company_id` 연결
   - 소속: 운송사 `companies` 행이 있으면 **그대로 사용**, 없으면 registry 값으로 생성 (위와 같음) → `company_members` 생성 (`ACTIVE`, `affiliation_type`, `member_role = DRIVER`, `approved_by_user_id = NULL`, `requested_at` = `approved_at` = `joined_at` = 지금)
   - **이미 있는 회사 행은 아무것도 바꾸지 않습니다** (`company_type`, `verification_status`, 대표자 등). 예: 한빛운수가 먼저 화주(`SHIPPER`)로 가입해 인증 전이어도, 그 행에 소속만 붙이고 승인 상태는 그대로 둡니다. 여기서 `APPROVED` 로 바꾸면 그 화주가 6단계 회사 인증 없이 운송 요청을 등록할 수 있게 됩니다. (운송사이면서 화주인 회사는 B 의 `is_shipper` · `is_carrier` 로 정식 표현)
   - `drivers`: 면허 · 만료일 · 화물 자격 반영, `verification_status = APPROVED`, `verified_at`
7. `driver_applications` 1행 저장 — **연결 칸까지 다 채운 상태로 한 번에**: `INITIAL`, 입력값 원문(`business_number_input` 등), `submitted_at` = `reviewed_at` = 지금, `reviewed_by_user_id` = NULL, 결과 `APPROVED` / `REJECTED` + `rejection_reason`, APPROVED 면 `independent_business_company_id` · `company_member_id`
   - **왜 6 → 7 순서인가**: ID 를 DB 가 만드는 방식(`IDENTITY`)이라 `save()` 하는 순간 INSERT 가 바로 실행됩니다. 연결 칸이 빈 채로 `APPROVED` 신청서를 먼저 저장하면 `chk_driver_application_type` 에 걸려 실패합니다. (PostgreSQL 의 CHECK 는 커밋 때까지 미룰 수 없음)
- 완료 기준: 10장 시나리오의 기사 케이스가 Postman 에서 모두 기대대로 + 승인된 기사가 신청을 한 번 더 호출하면 409 + `INDIVIDUAL` 에 `affiliationType` 을 넣어 보내면 400 (500 아님).

### 6단계 · 회사 화주 가입 변경 + 회사 인증 신청 (백엔드)
**문제 — 인증 전 회사 행이 사업자번호를 막음**: 사업자번호는 UNIQUE 입니다. 누가 남의 번호로 잘못(또는 일부러) 가입해 두면, 그 회사 행은 인증을 못 받은 채 남고 진짜 회사는 가입할 때 409 를 받습니다. 6-3 의 "번호가 틀렸다면 새로 가입해 주세요" 안내대로 하면 틀린 번호 행이 계속 남기 때문에 실제로 생길 수 있습니다.
**해결 — 차량(7단계 2번)과 같은 원칙**: 인증 전 행은 번호를 점유하지 못하고, **사업자 인증을 통과한 사람이 그 행을 가져갑니다.**

**회사 화주 가입 변경 (`AuthServiceImpl.signupCompany`)** — 지금의 `existsByBusinessNumber` → 409 를 아래로 바꿉니다. 회사 행 조회는 **잠금으로** (`CompanyRepository.findByBusinessNumberForUpdate`, `@Lock(PESSIMISTIC_WRITE)`).
- **왜 잠금이 필요한가**: 잠금 없이 "`NOT_APPROVED` 확인 → 소속 추가" 를 하면, 그 사이에 다른 담당자의 회사 인증(아래 2번에서 같은 행을 잠금)이 승인을 커밋할 수 있습니다. 그러면 인증도 안 한 새 계정이 **이미 승인된 회사의 `ACTIVE` 담당자**로 남습니다 (인증 쪽의 "다른 담당자 `leave()`" 가 끝난 뒤에 들어오므로). 잠금으로 읽으면 인증이 끝날 때까지 기다렸다가 `APPROVED` 를 보고 409 로 끝납니다.
| 같은 사업자번호의 회사 행 | 처리 |
|---|---|
| 없음 | 지금처럼 새 회사 행 + `OWNER` 소속 |
| 있고 `NOT_APPROVED` | **새 행을 만들지 않고 그 행에 `OWNER` 소속만 추가** (`CompanyMember.owner(user, company)`). 그 행은 아무것도 바꾸지 않음 — 가입 요청의 회사명 · 대표자 · 전화 · 주소는 쓰지 않음 |
| 있고 `APPROVED` | 409 `이미 등록된 사업자등록번호입니다.` (이미 인증된 회사 · 기사 인증이 만든 회사. B 에서 소유 확인 후 연결) |
- 한 회사 행에 인증 전 `OWNER` 가 여러 명일 수 있지만, 인증 전 회사는 운송 요청을 등록할 수 없고(8단계) 요청 목록은 요청한 사람 기준(`sender_user_id`)이라 서로의 요청이 보이지 않습니다.
- 이 규칙이 새 위험을 만들지는 않습니다: 남의 번호 · 대표자명 · 개업일자를 다 아는 사람은 이 규칙이 없어도 먼저 가입해서 인증할 수 있습니다 (국세청 진위확인 수준의 한계. 서류로 소유를 확인하는 것은 C).

**`POST /api/verifications/company` 처리 순서** (한 트랜잭션):
1. 내 `ACTIVE` 회사 소속의 **회사 id 만** 조회 (`select m.company.companyId from CompanyMember m where ...`). 없으면(개인 화주) 400 `개인 화주는 사업자 인증이 필요 없습니다.`
2. **회사 행 잠금**: `CompanyRepository.findByIdForUpdate(id)` (`@Lock(PESSIMISTIC_WRITE)`, 5단계 1번과 같은 방식). 같은 회사의 두 담당자가 동시에 인증해서 서로를 내보내는 것, 인증 도중에 새 담당자가 가입으로 붙는 것(위 가입 변경)을 막습니다.
3. **잠금 뒤에** 내 소속을 조회해 아직 `ACTIVE` 인지 확인. 기다리는 동안 다른 담당자가 인증을 끝내 내가 `LEFT` 가 됐으면 409 `다른 계정이 이 회사의 인증을 완료했습니다.`
   - 1번에서 소속 엔티티를 불러 두면 안 됩니다. JPA 는 같은 트랜잭션에서 이미 불러 둔 엔티티를 다시 조회해도 처음 값을 돌려주므로, 다른 트랜잭션이 바꾼 `LEFT` 가 안 보입니다.
4. 본인인증 안 했으면 400 `본인인증을 먼저 완료해 주세요.`
5. **회사가 이미 `APPROVED` 면 409 `이미 인증이 완료되었습니다.`** — 이 검사가 없으면 승인된 회사에 `reject(사유)` 가 불려 `APPROVED` + 거절 사유가 되고, `chk_company_verification_reason` 에 걸려 500 이 납니다.
6. `applyVerificationInput(openDate, representativeName)` — 개업일자 저장, 대표자명은 보냈을 때만 덮어씀
7. `BUSINESS` 검사 (사업자번호는 `companies` 에 저장된 값). registry 에서 아래 3개가 모두 맞아야 통과 (국세청 진위확인과 같은 3요소)
   - 사업자 상태가 정상(`ACTIVE`)
   - 대표자명 = registry `owner` (공백 제거 후 비교)
   - 개업일자 = registry `openDate`
   - **신청한 담당자가 대표자 본인일 필요는 없습니다.** 본인인증 이름과 대표자명은 비교하지 않습니다 (실제로 직원이 회사 대신 가입하는 경우가 많음). 기사 본인 사업자 검사(5단계 5번 "대표자 = 본인 실명")와 다른 점입니다.
8. 통과
   - `Company.approve(registry 의 name)` — 거절 사유 비움, 회사명을 registry 이름으로 (먼저 가입한 사람이 엉뚱한 회사명을 넣었을 수 있음)
   - **이 회사의 다른 `ACTIVE` 담당자 소속(`member_role` = `OWNER` · `MANAGER`, 나 제외)은 `leave()`** — 인증을 통과하지 못한 사람이 인증된 회사에 남지 않게. `DRIVER` 소속(기사)은 건드리지 않음
   - 내보낸 사람이 있으면 `clearContact()` — 회사 전화 · 주소는 그 사람이 가입 때 넣은 값이라 믿을 수 없으므로 비움 (회사 정보 수정 화면은 B)
9. 실패 → `Company.reject(사유)` (상태는 `NOT_APPROVED` 그대로, 소속은 아무도 안 바뀜)

### 7단계 · 차량 등록 · 검증 · 배정 (백엔드)
**차량 등록 `POST /api/vehicles`** (`VehicleServiceImpl.register`, 한 트랜잭션)
1. 기사 `APPROVED` 아니면 403
2. **같은 번호 차 확인** — 지금의 `existsByPlateNumber` → 409 를 아래로 바꿉니다. 조회는 잠금으로 (`VehicleRepository` 에 5단계 1번과 같은 방식의 `findByPlateNumberForUpdate`, `@Lock(PESSIMISTIC_WRITE)`)
   - 없음 → 새 차로 진행
   - 있고 `APPROVED` → 409 `이미 등록된 차량 번호입니다.`
   - 있고 `NOT_APPROVED` (인증 기능 전에 등록된 차) → **아래 3~4 검증을 통과하면 이 기사가 인수**. 단 그 차로 진행 중인 배차(`dispatches.status` 가 `ASSIGNED` · `DEPARTED` · `PICKED_UP`)가 있으면 409 `운행 중인 차량이라 지금은 등록할 수 없습니다.`
   - **왜 인수를 허용하나**: 차량번호가 UNIQUE 라서, 남의 차를 미리 등록해 둔 미승인 차가 있으면 진짜 차주 · 수탁 차주가 영원히 409 를 받습니다. 미승인 차는 수락에 쓸 수 없으므로(3-5 ①) 원래 등록자가 잃는 기능이 없고, 인수는 3~4 검증(명의자 · 수탁 차주 · 직영 소속)을 통과한 사람만 할 수 있습니다. 원래 등록자가 진짜 차주라면 `/verify` 로 먼저 승인받으면 됩니다.
3. registry 에서 차량 확인: 존재 · 영업용 · 차종/톤수 일치
4. registry 의 명의로 분기 (3-2 표). **기사 쪽과 차 쪽을 둘 다 봅니다.**
   - **본인 명의 차** (`owner.type = PERSON`)
     - 명의자 이름 = 본인 실명
     - 기사가 `operates_independently = true` **이고** 소속 관계가 `JIIP` 가 아님 (개인 · 혼합)
     - → `Vehicle.ofDriver(...)` (`USER`)
   - **운송사 명의 차** (`owner.type = COMPANY`)
     - 그 운송사에 내 `ACTIVE` 소속이 있어야 함
     - 차에 수탁 차주가 있음(지입 차) → 수탁 차주 = 본인 **이고** 내 소속이 `JIIP` (둘 중 어느 쪽이 틀렸는지에 따라 실패 문구가 다름, 6-5)
     - 차에 수탁 차주가 없음(회사 차) → 내 소속이 `DIRECT`
     - → `Vehicle.ofCompany(...)` (`COMPANY`) + `VehicleAssignment` 생성 (`company_member_id` = 위에서 찾은 내 소속)
5. 저장
   - 새 차: 4번의 생성 메서드로 저장
   - 인수 (2번의 `NOT_APPROVED` 차): 새로 만들지 않고 그 행을 고침 — `changeOwnerToUser(나)` 또는 `changeOwnerToCompany(운송사)` → **`changeSpec(입력한 차종, 톤수)`** → 현재 배정이 있으면 `end()` → **`vehicleAssignmentRepository.flush()`** → 회사 명의면 새 `VehicleAssignment` 저장
     - **왜 `changeSpec` 이 필요한가**: 3번은 "입력값 = registry" 만 확인합니다. 기존 행의 차종 · 톤수가 틀린 채(예: 실제 윙 5톤인데 `CARGO 1.0`)로 남으면 틀린 제원으로 `APPROVED` 가 되고, 수락할 때 그 값으로 맞는 차를 찾게 됩니다. 입력값은 3번에서 registry 와 같다고 확인됐으므로 그 값으로 덮어씁니다.
     - 운행 상태(`AVAILABLE` / `MAINTENANCE` / `RETIRED`)는 그대로 둡니다. 새 주인이 상태 변경 API 로 바꿉니다.
   - 통과 → `verification_status = APPROVED`. 실패 → 400 + 사유, 아무것도 저장 · 변경 안 함 (인수 대상 차도 그대로)
   - **왜 `flush()` 가 필요한가**: `end()` 는 UPDATE 라서 트랜잭션 끝에 실행되지만, 새 배정 `save()` 는 `IDENTITY` 라 바로 INSERT 됩니다. flush 없이 저장하면 옛 배정이 아직 `ended_at IS NULL` 인 상태에서 새 배정이 들어가 `ux_vehicle_one_active_assignment` 에 걸립니다 (그러면 409 "동시에 같은 처리…" 로 잘못 보임).

**기존 차 재검증 `POST /api/vehicles/{vehicleId}/verify`**: 내 명의 차 또는 나에게 배정된 차만. 위 3~5 와 같고 (5번의 "인수" 와 같은 방식으로 그 행을 고침), registry 명의에 맞게 `owner_type` · 배정을 고침. 배정을 바꿀 때 `end()` → `flush()` → 새 배정 순서도 같음.
- 재검증은 입력을 받지 않으므로 3번은 **저장된 차종 · 톤수**를 registry 와 비교합니다. 다르면 400 `차종 또는 톤수가 등록 정보와 다릅니다. 올바른 차종 · 톤수로 다시 등록해 주세요.`
- 이때 같은 번호로 `POST /api/vehicles` 를 다시 호출하면 2번의 "미승인 차 인수" 로 처리되어 본인이 올바른 제원으로 인수합니다 (제원을 고치는 별도 API 는 만들지 않음).

**내 차 목록 `GET /api/vehicles/me`**: 내 명의 차 + 나에게 현재 배정된 차.

**상태 변경 `PATCH /api/vehicles/{id}/status`**: 내 명의 차 또는 나에게 배정된 차만.

**수락 로직 (`AcceptServiceImpl.findSuitableVehicle`)**: 위 목록 중 `APPROVED` + 차종 · 톤수 + 운행 가능.

**A 의 한계 — 회사 차는 먼저 승인받은 기사 1명만**: 차량번호가 UNIQUE 이고 기사가 직접 등록하는 구조라, 같은 운송사의 두 번째 직영 기사가 이미 승인된 회사 차를 등록하면 409 `이미 등록된 차량 번호입니다.` 입니다. 운송사가 차를 배정 · 교대하는 기능은 C.

### 8단계 · 승인 전 기능 잠금 (백엔드)
| 위치 | 조건 | 실패 응답 |
|---|---|---|
| `AcceptServiceImpl.accept` (요청 수락) | 기사 `APPROVED` | 403 `기사 인증을 완료해야 요청을 수락할 수 있습니다.` |
| `AcceptServiceImpl.findSuitableVehicle` | 승인된 차만 (3-5 ①) | 400 `요청 조건에 맞는 승인된 운행 가능 차량이 없습니다.` |
| `AcceptServiceImpl` 상세의 `Eligibility` | `verified` 필드 추가, `canAccept` 에 포함, `hasVehicle` 은 승인된 차 기준 | — |
| `VehicleServiceImpl` (등록 · 재검증) | 기사 `APPROVED` | 403 `기사 인증을 완료해야 차량을 등록할 수 있습니다.` |
| `ShipmentServiceImpl.create` (운송 요청 등록) | 회사 화주 = 회사 `APPROVED` / 개인 화주 = 본인인증 | 403 `인증을 완료해야 운송 요청을 등록할 수 있습니다.` |

- 조회 기능(목록 · 상세 · 내 정보)은 막지 않습니다. **수락 · 등록만** 막습니다.
- 개인 화주 구분: `user_type = COMPANY` 인데 `ACTIVE` 회사 소속이 없으면 개인 화주 (지금 코드 방식 그대로).

### 9단계 · 프론트 화면 — 7장

### 10단계 · 선택
- 국세청 사업자 상태조회 실제 연동 (`BusinessVerifier` 구현 교체, 인증키는 환경변수)

---

## 6. API 계약 (구현하면서 바뀌면 이 문서를 먼저 수정)

모든 응답은 기존과 같이 `{ success, data, message }`, 로그인 필요(`Authorization: Bearer <토큰>`).
에러는 기존 `GlobalExceptionHandler` 형식 그대로 (`success: false`, `message` 에 사유).

### 6-1. 본인인증
```
POST /api/verifications/phone/request        (로그인한 누구나)
요청: { "phone": "010-2222-2222" }           ← 화면에는 가입 때 번호를 미리 채움
응답: { "expiresInSeconds": 180, "demoCode": "482913" }   ← 시연용. 화면에 "인증번호: 482913" 표시
에러: 400 형식 오류 / 404 "등록되지 않은 휴대폰 번호입니다." (registry 에 없음)

POST /api/verifications/phone/confirm
요청: { "phone": "010-2222-2222", "code": "482913" }
응답: { "phoneVerified": true, "verifiedName": "김지입" }
에러: 400 "인증번호가 올바르지 않습니다." / 400 "인증번호가 만료되었습니다."
     400 "가입한 이름과 휴대폰 명의자가 다릅니다."
```
- 성공하면 이 번호로 `users.phone` 이 바뀝니다.

### 6-2. 기사 인증 신청
```
POST /api/verifications/driver               (기사)
요청: {                                        ← 예: 김지입이 실수로 "혼합" 을 고른 경우
  "requestedType": "HYBRID",                   ← 필수. INDIVIDUAL | COMPANY | HYBRID (6-4 workTypes 에서 그대로 복사)
  "affiliationType": "DIRECT",                 ← COMPANY · HYBRID 필수, INDIVIDUAL 이면 null. DIRECT | JIIP
  "licenseNumber": "11-24-123456-01",          ← 전원
  "licenseExpiryDate": "2029-05-01",           ← 전원
  "freightCertificateNumber": "2024-001234",   ← 전원
  "businessNumber": "1234567891",              ← INDIVIDUAL · HYBRID 필수 (본인 사업자)
  "carrierBusinessNumber": "2208162517"        ← COMPANY · HYBRID 필수 (소속 운송사)
}
응답: {
  "applicationId": 12,
  "status": "REJECTED",               ← APPROVED | REJECTED
  "verifiedAt": null,                  ← APPROVED 일 때 시각
  "checks": [
    { "item": "IDENTITY",     "label": "본인인증",       "passed": true,  "message": "확인됨" },
    { "item": "LICENSE",      "label": "운전면허",       "passed": true,  "message": "정상" },
    { "item": "FREIGHT_CERT", "label": "화물운송 자격",  "passed": true,  "message": "정상" },
    { "item": "BUSINESS",     "label": "본인 사업자",    "passed": true,  "message": "계속사업자" },
    { "item": "CARRIER",      "label": "소속 운송사",    "passed": false, "message": "한빛운수의 직영 기사 명단에 없습니다." }
  ]
}
에러: 400 "본인인증을 먼저 완료해 주세요."
     400 "개인 방식은 소속 관계를 선택하지 않습니다." (INDIVIDUAL + affiliationType)
     400 "소속 관계(직영 / 지입)를 선택해 주세요." (COMPANY · HYBRID 인데 affiliationType 없음)
     400 "지입 기사는 본인 사업자번호가 필요합니다." (COMPANY + JIIP, 또는 지입인데 businessNumber 없음)
     400 "소속 운송사 사업자번호를 입력해 주세요." (방식별 필수값 누락)
     400 입력값 형식 / 409 "이미 인증이 완료되었습니다."
     409 "동시에 같은 처리가 진행되었습니다. 잠시 후 다시 시도해 주세요." (5단계 1번)
```
- 검증 결과가 REJECTED 여도 **HTTP 200** 입니다. (요청 처리는 성공, 결과가 불합격) → 화면은 `data.status` 로 분기.
- `checks` 에는 **그 방식에 필요한 항목만** 들어갑니다 (3-4 표).
- 거절돼도 신청서가 남으므로, 다시 들어오면 마지막 입력값이 미리 채워집니다 (6-4 `prefill`).

### 6-3. 회사 인증 신청
```
POST /api/verifications/company              (회사 화주, 소속 회사가 있는 경우)
요청: { "openDate": "2020-03-15", "representativeName": "홍길동" }
      ← openDate 필수. representativeName 은 선택 (보내면 덮어씀)
      ← businessNumber 는 받지 않음. 가입한 회사의 번호로 검증 (3-5 ②)
응답: 6-2 와 같은 형식 (applicationId 없음)
      checks: { "item": "IDENTITY", "label": "본인인증" }, { "item": "BUSINESS", "label": "사업자" }
에러: 400 "개인 화주는 사업자 인증이 필요 없습니다." / 400 "본인인증을 먼저 완료해 주세요."
     409 "이미 인증이 완료되었습니다." / 409 "다른 계정이 이 회사의 인증을 완료했습니다."
     400 입력값 형식 (6단계 순서)
```
- `openDate`(개업일자)는 국세청 진위확인 API 가 요구하는 값이라 미리 받습니다.
- 사업자번호가 확인되지 않으면 사유: "가입한 사업자번호가 확인되지 않습니다. 번호가 틀렸다면 새로 가입해 주세요."
  (틀린 번호로 만든 회사 행은 인증 전이라 그 번호의 진짜 회사가 가입 · 인증하는 것을 막지 않습니다. 6단계)

### 6-4. 내 인증 상태
```
GET /api/verifications/me
응답 (기사): {
  "phoneVerified": true,
  "verificationStatus": "REJECTED",       ← NOT_SUBMITTED | APPROVED | REJECTED | SUSPENDED (아래 표)
  "rejectionReason": "소속 운송사: 한빛운수의 직영 기사 명단에 없습니다.",
  "verifiedAt": null,
  "approved": null,                        ← APPROVED 일 때 { "workType": "JIIP", "carrierName": "한빛운수", "businessName": "김지입운송" }
  "workTypes": [                           ← 화면의 "일하는 방식" 선택지. 프론트는 이 표를 그대로 사용
    { "key": "DIRECT",     "label": "직영", "description": "운송사 직원 · 회사 차",
      "requestedType": "COMPANY",    "affiliationType": "DIRECT",
      "requiredItems": ["IDENTITY", "LICENSE", "FREIGHT_CERT", "CARRIER"] },
    { "key": "JIIP",       "label": "지입", "description": "내 차 · 운송사 명의 · 개인사업자",
      "requestedType": "HYBRID",     "affiliationType": "JIIP",
      "requiredItems": ["IDENTITY", "LICENSE", "FREIGHT_CERT", "BUSINESS", "CARRIER"] },
    { "key": "INDIVIDUAL", "label": "개인", "description": "내 차 · 내 명의 노란 번호판",
      "requestedType": "INDIVIDUAL", "affiliationType": null,
      "requiredItems": ["IDENTITY", "LICENSE", "FREIGHT_CERT", "BUSINESS"] },
    { "key": "MIXED",      "label": "혼합", "description": "운송사 직영 + 내 개인 운송사업",
      "requestedType": "HYBRID",     "affiliationType": "DIRECT",
      "requiredItems": ["IDENTITY", "LICENSE", "FREIGHT_CERT", "BUSINESS", "CARRIER"] }
  ],
  "prefill": {                             ← 입력칸 미리 채우기 (마지막 신청서 → 없으면 가입 값). 없는 값은 null
    "workType": "MIXED",
    "phone": "010-2222-2222",
    "licenseNumber": "11-24-123456-01",
    "licenseExpiryDate": "2029-05-01",
    "freightCertificateNumber": "2024-001234",
    "businessNumber": "1234567891",
    "carrierBusinessNumber": "2208162517"
  }
}
응답 (회사 화주): { "phoneVerified", "verificationStatus", "rejectionReason", "verifiedAt",
                    "requiredItems": ["IDENTITY", "BUSINESS"],
                    "prefill": { "phone", "companyBusinessNumber"(읽기 전용), "representativeName", "openDate" } }
응답 (개인 화주): { "phoneVerified", "verificationStatus", "requiredItems": ["IDENTITY"] }
```
**`verificationStatus` 계산 방법** (DB 값은 `NOT_APPROVED / APPROVED / SUSPENDED` 3개뿐이라 서버가 화면용으로 바꿔 줌)
| DB 상태 | 마지막 신청서 | 화면용 값 |
|---|---|---|
| `APPROVED` | — | `APPROVED` |
| `SUSPENDED` | — | `SUSPENDED` (A 에서는 안 생김) |
| `NOT_APPROVED` | 없음 | `NOT_SUBMITTED` |
| `NOT_APPROVED` | `REJECTED` | `REJECTED` |
- 회사는 신청서 테이블이 없으므로 `NOT_APPROVED` + `verification_rejection_reason` 이 있으면 `REJECTED`, 없으면 `NOT_SUBMITTED`. (승인 시 사유를 비우므로 `APPROVED` 와 섞이지 않음)
- 개인 화주는 본인인증 완료 = `APPROVED`.

### 6-5. 차량
```
POST /api/vehicles                           (기존 API, 요청 형식 그대로)
요청: { "plateNumber": "경기34사5678", "vehicleType": "WING", "tonnage": 5.0 }
응답: 기존 + { "ownerType": "COMPANY", "ownerCompanyName": "한빛운수", "verificationStatus": "APPROVED" }
에러: 403 미인증 기사 / 409 "이미 등록된 차량 번호입니다." (이미 승인된 차)
     409 "운행 중인 차량이라 지금은 등록할 수 없습니다." (미승인 차 인수인데 진행 중 배차 있음)
     400 검증 실패 사유 (아래)
     ※ 같은 번호의 미승인 차가 있으면 검증 통과 시 그 차를 인수 (7단계 2번). 응답 형식은 새 등록과 같음

POST /api/vehicles/{vehicleId}/verify        (신규: 기존 미승인 차 재검증)
응답: { "verificationStatus": "APPROVED", "verifiedAt": "..." } / 실패 400 + 사유

GET /api/vehicles/me                         (내 명의 차 + 나에게 배정된 차)
차량마다: 기존 + ownerType, ownerCompanyName, verificationStatus, verifiedAt
```
차량 검증 실패 사유 (7단계 3 · 4번 순서):
- `등록되지 않은 차량번호입니다.`
- `자가용 차량은 등록할 수 없습니다. (영업용 노란 번호판만 가능)`
- `차종 또는 톤수가 등록 정보와 다릅니다.` (재검증에서는 뒤에 `올바른 차종 · 톤수로 다시 등록해 주세요.` 를 붙임 — 같은 번호로 다시 등록하면 인수로 고쳐짐)
- `차량 명의자가 본인이 아닙니다.` (본인 명의 차인데 명의자 ≠ 본인)
- `본인 명의 차량은 개인 · 혼합 기사만 등록할 수 있습니다.` (직영 · 지입)
- `소속된 운송사의 차량이 아닙니다.` (운송사 명의인데 그 회사 소속이 아님)
- `이 차량의 수탁 차주가 본인이 아닙니다.` (지입 차인데 수탁 차주 ≠ 본인)
- `지입 차량은 지입 소속으로 인증한 기사만 등록할 수 있습니다.` (지입 차의 수탁 차주는 본인인데 내 소속이 직영)
- `지입 기사는 본인이 수탁 차주인 차량만 등록할 수 있습니다.` (회사 차인데 내 소속이 지입)

### 6-6. 기존 API 변경
| API | 변경 |
|---|---|
| `POST /api/auth/signup/driver` | `driverType` 칸 없어짐 (보내도 무시됨, 에러 아님) |
| `POST /api/auth/signup/company` | 같은 사업자번호의 **인증 전** 회사가 있으면 409 대신 그 회사에 소속으로 가입 (요청 형식 · 응답 그대로). 인증된 회사 번호면 409 그대로 (6단계) |
| `GET /api/users/me` | 최상위에 `phoneVerified`, `verificationStatus` 추가. `driver.driverType` 삭제 |
| `GET /api/requests/open/{id}` | `eligibility.verified` 추가, `canAccept` 에 반영, `hasVehicle` 은 승인된 차 기준 |
| `POST /api/requests/{id}/accept` | 미인증 기사 → 403 / 승인된 차 없음 → 400 |
| `POST /api/requests` | 미인증 화주 → 403 |
| `POST /api/vehicles` · `GET /api/vehicles/me` | 6-5 |

---

## 7. 프론트 작업

| 화면 / 위치 | 할 일 |
|---|---|
| **회원가입 `SignupPage`** (기사) | **기사 유형 선택칸 삭제** (`driverType`). 안내 문구: "일하는 방식(직영 · 지입 · 개인 · 혼합)은 가입 후 인증할 때 선택해요" |
| **인증 페이지 (신규)** `/driver/verify` | ① 본인인증 영역 (번호 입력 → `demoCode` 표시 → 확인) ② **일하는 방식 선택**: `workTypes` 의 `label` + `description` 을 카드로 표시, 고르면 그 항목의 `requiredItems` 로 입력칸 전환 ③ 입력칸 (`BUSINESS` → 본인 사업자번호, `CARRIER` → 소속 운송사 사업자번호), **`prefill` 로 미리 채움** ④ 신청 시 고른 항목의 `requestedType` · `affiliationType` 을 그대로 보냄 (개인은 `affiliationType: null`) ⑤ 결과를 항목별 ✅/❌ + 사유 ⑥ REJECTED 면 수정 · 방식 변경 후 재신청 |
| **인증 페이지 (신규)** `/company/verify` | 본인인증 + 사업자번호 **읽기 전용** 표시 + 대표자명(수정 가능) + 개업일자 입력 |
| **시연용 자동 입력 버튼** | 인증 페이지에 방식별 "정상 예시 / 실패 예시 채우기" (10장 번호). 판단은 서버가 하므로 프론트에 번호를 둬도 괜찮음 |
| **인증 안내 배너** | `verificationStatus !== 'APPROVED'` 면 레이아웃 상단에 "인증을 완료해야 ○○할 수 있어요 [인증하기]" (`CompanyLayout`, `DriverLayout`) |
| 기사 요청 상세 `OpenRequestDetailPage` | `eligibility.verified === false` 면 수락 버튼 비활성 + "기사 인증 필요" / `hasVehicle === false` 면 "승인된 차량 필요" |
| 운송 요청 등록 `RequestCreatePage` | 미인증이면 폼 대신 안내 + 인증 페이지 링크 (서버도 403) |
| 차량 `VehiclesPage` | 미인증 기사면 등록 폼 대신 안내 + 링크 / 목록에 **명의(내 명의 · ○○운수 명의)**, **승인 상태 배지**, 미승인 차에 **[검증하기]** 버튼 / 400 사유는 기존 `errorMessage` 로 표시 |
| 내 정보 페이지 | 일하는 방식 · 소속 운송사 · 인증 상태 · 인증 시각 (`/api/verifications/me` 의 `approved`) |
| `axios.js` | 변경 없음 |
| `userSlice` | 인증 상태는 `/api/users/me` 로 받아서 사용 (쿠키에 저장하지 않기 — 인증 후 바로 바뀌어야 함) |

---

## 8. 주의사항

- **ddl-auto 는 칸 · 제약을 지우지 않습니다.** 엔티티에서 뺀 칸(`driver_type`)과 전체 UNIQUE(`company_members`)는 4-3 SQL 로 직접 지워야 합니다.
- **기존 enum 에 값을 추가하면 저장이 실패합니다.** Hibernate 가 테이블을 만들 때 붙인 자동 CHECK 가 옛 값만 허용하기 때문입니다. A 에서는 4-3 (0) 으로 처리하고, **앞으로 어떤 enum 이든 값을 추가할 때마다** 같은 방법(자동 CHECK 조회 → 삭제 → 새 값 포함해 다시 추가)을 써야 합니다. (B 의 `ShipmentStatus` 등 값 변경 때도 해당)
- **기존 행이 있는 테이블에 NOT NULL 칸을 추가**하려면 기본값이 필요합니다 (4-4).
- **ID 가 `IDENTITY` 라 `save()` = 바로 INSERT** 입니다. CHECK 가 걸린 행은 연결 칸을 다 채운 뒤에 저장합니다 (5단계 6 → 7 순서). 반대로 UPDATE 는 트랜잭션 끝에 실행되므로, **옛 배정 `end()` 뒤 새 배정을 저장할 때는 사이에 `flush()`** (7단계 5번).
- **동시 처리**: 같은 기사의 중복 신청은 기사 행 잠금, 같은 차량 번호는 차량 행 잠금, 회사 가입(인증 전 행에 붙기)과 회사 인증은 회사 행 잠금, 서로 다른 기사가 같은 회사 행 · 같은 새 차량 번호를 동시에 만드는 경우는 UNIQUE 위반(`23505`) → 409 로 처리합니다 (5단계 1번, 3단계 `GlobalExceptionHandler`). **CHECK · NOT NULL 위반은 409 로 바꾸지 않고 500 + 로그** (코드 버그이므로).
- **미승인 차는 번호를 점유하지 못합니다**: 같은 번호의 미승인 차는 검증을 통과한 기사가 인수합니다 (7단계 2번). 그래서 `ver2` DB 의 기존 테스트 차를 지울 필요가 없습니다.
- **DB CHECK 와 같은 규칙은 서비스에서 먼저 400 으로** 거절합니다. CHECK 에 걸리면 500 이 됩니다 (5단계 3번).
- **회사 가입 충돌 (A 의 한계)**: **인증된(`APPROVED`)** 회사 행 — 기사 인증이 만든 운송사 · 기사 본인 사업체, 이미 인증된 화주 — 과 같은 사업자번호로는 회사 화주 가입이 안 됩니다 (`signupCompany` 의 409 `이미 등록된 사업자등록번호입니다.`). 시연 데이터는 번호가 겹치지 않게 만들고, B 에서 "이미 있는 회사 행에 화주로 연결 + 사업자 소유 확인" 으로 해결합니다.
- **인증 전 회사 행은 사업자번호를 점유하지 못합니다**: 같은 번호로 가입하면 그 행에 소속으로 붙고, 사업자 인증을 통과한 사람이 회사를 가져가며 나머지 담당자는 `LEFT` 가 됩니다 (6단계). 기사 본인 사업자 검사도 인증 전 행의 소속은 따지지 않습니다 (5단계 5번).
  - `LEFT` 가 된 계정은 회사 소속이 없으므로 8단계 규칙상 **개인 화주처럼** 동작합니다 (본인인증하면 개인으로 운송 요청 가능). 맞는 번호로 다시 쓰려면 새로 가입합니다.
- **이미 있는 회사 행은 다른 기능이 재사용해도 바꾸지 않습니다** (`company_type`, `verification_status`, 회사명 등). 5단계 6번, 6단계 가입. 회사 행을 바꾸는 것은 **그 회사 자신의 사업자 인증(6단계)** 뿐입니다.
- **부분 UNIQUE · CHECK 는 DB 마다 직접 실행**: `ver2` DB 에 한 번, 나중에 공용 DB 에 합칠 때 한 번 더 (팀 공지).
- **`application.properties`**: 지금 `ver2` DB 를 가리킵니다. 다른 브랜치에 합치기 전에 접속 정보를 원래대로 되돌릴 것.
- **기존 테스트 계정**: 인증 전 상태가 되므로 시연 전에 한 번씩 인증. registry 에 시드 계정과 같은 이름을 넣어두면 편함.
- **이름 비교**: 공백 제거 후 비교 (`"김 기사"` = `"김기사"`).
- **사업자번호는 항상 숫자 10자리로 저장 · 조회** (`common.util.BusinessNumbers.normalize`, 하이픈 제거). 회사 가입은 `000-00-00000` 입력을 받으므로, 정규화하지 않으면 같은 회사가 `220-81-62517` 과 `2208162517` 두 행이 되어 UNIQUE · 회사 행 재사용 · 인증 전 행 인수 규칙이 모두 깨집니다. 기사 인증 입력 · registry 조회 · 회사 가입 모두 같은 함수를 씁니다.
- **같은 번호 중복 인증 방지**: 면허 · 화물 자격 · 본인 사업자번호는 다른 승인 계정이 쓰면 실패. **운송사 사업자번호는 제외** (한 운송사에 기사 여러 명이 정상).
- **회사 차 공유**: 실제로는 회사 차 한 대를 여러 직영 기사가 번갈아 타지만, A 에서는 **먼저 승인받은 기사 1명**만 씁니다 (7단계 끝). 교대 배정은 C.
- **비밀값**: 국세청 실제 연동 시 인증키는 환경변수로.
- **A 에서 일부러 안 하는 것**: 승인 후 방식 변경 · 이직, 회사 사업자번호 수정, 관리자 심사 → C.

---

## 9. 다음 덩어리 (목록만)

### B. ver08 나머지 전환 (A 끝난 뒤, 별도 로드맵)
- `users`: `user_type` → `is_driver` · `is_requester` · `is_platform_admin` (JWT 권한 · `SecurityConfig` 수정 포함), 이메일 `lower()` UNIQUE + 저장 시 소문자
- `companies`: `company_type` → `is_shipper` · `is_carrier`, `business_type` 추가. 회사 화주 가입 시 이미 있는 회사 행(운송사 등)에 연결 + 사업자 소유 확인 (8장 "회사 가입 충돌" 해결)
- `company_members`: `member_role` → `company_member_roles`
- `shipments`: `request_type`, `created_by_user_id`, `request_channel`, 상하차 연락처 등 새 칸 / `estimated_fee` → `estimated_fare` · `agreed_fare` / 상태 값 변경 (`CANCELED` → `CANCELLED`, `IN_TRANSIT` 제거, `QUOTING` · `WAITING_DISPATCH` · `DELIVERED` 추가)
- `dispatches` → `shipment_applications`(기사 신청) + `shipment_assignments`(선정 후 배차). "기사가 바로 수락" 흐름을 어떻게 유지할지 결정 필요
- 배차의 운송 수행 회사(`shipment_assignments.carrier_company_id`): 개인 · 혼합은 본인 사업체 가능, **지입은 소속 운송사만** (본인 운송사업 허가 없음)
- 차종 값 변경 (`WING` → `WING_BODY`, `BOX` · `FREEZER` 추가)
- 전환 후 `ddl-auto=validate` + 스키마는 SQL 파일로 관리하는 방식 검토

### C. 3차(앱)
- `verification_documents` (서류 사진) · OCR · 관리자 심사 화면 (`reviewed_by_user_id`)
- 변경 · 갱신 신청 (`application_kind = CHANGE / RENEWAL`), 운송사 소속 승인 화면, 회사 차 배정 · 교대
- `vehicle_inspections`, 계좌 확인, 주선사

---

## 10. 가상 기관 데이터 (`registry.json`) 구조 — 예시

```json
{
  "people": [
    { "phone": "010-1111-1111", "name": "최직영" },
    { "phone": "010-2222-2222", "name": "김지입" },
    { "phone": "010-3333-3333", "name": "박개인" },
    { "phone": "010-5555-5555", "name": "정혼합" },
    { "phone": "010-4444-4444", "name": "이화주" }
  ],
  "licenses": [
    { "number": "11-22-222222-02", "name": "최직영", "status": "VALID",     "expiresAt": "2030-03-01" },
    { "number": "11-24-123456-01", "name": "김지입", "status": "VALID",     "expiresAt": "2029-05-01" },
    { "number": "11-21-333333-03", "name": "박개인", "status": "VALID",     "expiresAt": "2031-07-01" },
    { "number": "11-23-555555-06", "name": "정혼합", "status": "VALID",     "expiresAt": "2030-11-01" },
    { "number": "11-20-000000-04", "name": "정정지", "status": "SUSPENDED", "expiresAt": "2028-01-01" },
    { "number": "11-15-999999-05", "name": "한만료", "status": "VALID",     "expiresAt": "2025-01-01" }
  ],
  "freightCerts": [
    { "number": "2023-005678", "name": "최직영", "status": "VALID" },
    { "number": "2024-001234", "name": "김지입", "status": "VALID" },
    { "number": "2022-009012", "name": "박개인", "status": "VALID" },
    { "number": "2021-003456", "name": "정혼합", "status": "VALID" }
  ],
  "businesses": [
    { "number": "2208162517", "name": "한빛운수",   "owner": "한대표", "type": "CORPORATION",     "openDate": "2010-04-01", "status": "ACTIVE" },
    { "number": "1234567891", "name": "김지입운송", "owner": "김지입", "type": "SOLE_PROPRIETOR", "openDate": "2021-06-01", "status": "ACTIVE" },
    { "number": "3456789013", "name": "박개인화물", "owner": "박개인", "type": "SOLE_PROPRIETOR", "openDate": "2019-09-01", "status": "ACTIVE" },
    { "number": "5678901230", "name": "정혼합운송", "owner": "정혼합", "type": "SOLE_PROPRIETOR", "openDate": "2022-02-01", "status": "ACTIVE" },
    { "number": "1018600006", "name": "폐업상사",   "owner": "폐업자", "type": "SOLE_PROPRIETOR", "openDate": "2015-01-01", "status": "CLOSED" },
    { "number": "4567890121", "name": "이화주물산", "owner": "이화주", "type": "CORPORATION",     "openDate": "2020-03-15", "status": "ACTIVE" }
  ],
  "carriers": [
    { "businessNumber": "2208162517", "directDrivers": ["최직영", "정혼합"], "consignees": ["김지입"] }
  ],
  "vehicles": [
    { "plate": "경기12바3456", "usage": "BUSINESS", "vehicleType": "CARGO", "tonnage": 5.0,
      "owner": { "type": "COMPANY", "businessNumber": "2208162517" }, "consignee": null },
    { "plate": "경기56바7890", "usage": "BUSINESS", "vehicleType": "CARGO", "tonnage": 2.5,
      "owner": { "type": "COMPANY", "businessNumber": "2208162517" }, "consignee": null },
    { "plate": "경기34사5678", "usage": "BUSINESS", "vehicleType": "WING",  "tonnage": 5.0,
      "owner": { "type": "COMPANY", "businessNumber": "2208162517" }, "consignee": "김지입" },
    { "plate": "서울56아7890", "usage": "BUSINESS", "vehicleType": "REFRIGERATED", "tonnage": 1.0,
      "owner": { "type": "PERSON", "name": "박개인" }, "consignee": null },
    { "plate": "인천78자1234", "usage": "BUSINESS", "vehicleType": "CARGO", "tonnage": 1.0,
      "owner": { "type": "PERSON", "name": "정혼합" }, "consignee": null },
    { "plate": "12가3456",     "usage": "PRIVATE",  "vehicleType": "CARGO", "tonnage": 1.0,
      "owner": { "type": "PERSON", "name": "박개인" }, "consignee": null }
  ]
}
```
- 실제 파일: `backend/src/main/resources/mock/registry.json` (위와 같음 + 개인 화주 시연용 `박화주` 휴대폰). 사업자번호는 모두 **검증번호 공식을 통과하는 번호**이고, 틀린 번호가 들어가면 서버 시작 때 `MockRegistry` 가 실패시킵니다.
- 회사 화주 가입도 검증번호가 틀린 사업자번호는 400 으로 막습니다 (`AuthServiceImpl.signupCompany`).
- 화주 회사(이화주물산)와 운송사 · 기사 본인 사업체 번호는 **겹치지 않게** 둡니다 (8장 "회사 가입 충돌").
- 상태 값: 면허 `VALID / SUSPENDED / REVOKED`, 자격 `VALID / REVOKED`, 사업자 `ACTIVE / SUSPENDED / CLOSED`, 차량 용도 `BUSINESS(노란 번호판) / PRIVATE`.
- 차종은 A 단계에서는 지금 코드의 `VehicleType` (`CARGO / WING / REFRIGERATED`) 을 씁니다. B 에서 ver08 값으로 바꿀 때 이 파일도 같이 변경.
- `businesses` 의 `name` · `owner` · `openDate` 는 승인 시 우리 `companies` 행을 만들 때 `company_name` · `representative_name` · `open_date` 로 그대로 복사됩니다 (사용자가 따로 입력하지 않음). `type` 은 A 에서는 복사할 칸이 없어 쓰지 않고, B 에서 `companies.business_type` 을 추가할 때 이 값으로 채웁니다.
- `consignee`(수탁 차주)는 원래 등록원부가 아니라 운송사 · 협회 쪽 위·수탁 계약 자료지만, 시연용으로 단순화해 차량에 붙였습니다. `null` 이면 회사 차(직영용).
- 영업용 번호판은 용도 기호가 `바 · 사 · 아 · 자` 입니다. (`가` 등은 자가용)

### 시연용 시나리오 (2단계 완료 후 실제 번호로 채우기)
| 시나리오 | 결과 |
|---|---|
| 직영 최직영 (한빛운수 직영 명단) | APPROVED → 회사 차 `경기12바3456` 등록 → 운송사 명의 + 배정 생성 |
| 지입 김지입 (본인 사업자 + 한빛운수 수탁 차주) | APPROVED → 지입 차 `경기34사5678` 등록 → 운송사 명의 + 배정 생성 |
| 개인 박개인 (본인 사업자) | APPROVED → `서울56아7890` 등록 → 본인 명의 |
| 혼합 정혼합 (본인 사업자 + 한빛운수 직영) | APPROVED → `인천78자1234`(본인 명의) + 회사 차 `경기56바7890` 둘 다 등록 |
| 정지된 면허 | REJECTED — 운전면허: 정지된 면허입니다. |
| 만료된 면허 | REJECTED — 운전면허: 유효기간이 지났습니다. |
| 자격증 이름 불일치 | REJECTED — 화물운송 자격: 이름이 일치하지 않습니다. |
| 폐업 사업자 | REJECTED — 본인 사업자: 폐업한 사업자입니다. |
| 김지입이 "혼합"(직영 소속)으로 신청 | REJECTED — 소속 운송사: 한빛운수의 직영 기사 명단에 없습니다. → "지입"으로 재신청하면 APPROVED |
| 지입인데 사업자번호 없이 신청 | 400 — 지입 기사는 본인 사업자번호가 필요합니다. |
| "개인" 인데 `affiliationType` 을 보냄 | 400 — 개인 방식은 소속 관계를 선택하지 않습니다. |
| 승인된 기사가 다시 신청 | 409 — 이미 인증이 완료되었습니다. |
| 최직영이 김지입의 지입 차 `경기34사5678` 등록 | 실패 — 이 차량의 수탁 차주가 본인이 아닙니다. |
| 김지입이 회사 차 `경기12바3456` 등록 | 실패 — 지입 기사는 본인이 수탁 차주인 차량만 등록할 수 있습니다. |
| 박개인이 한빛운수 차 등록 | 실패 — 소속된 운송사의 차량이 아닙니다. |
| 최직영이 박개인 명의 차 `서울56아7890` 등록 | 실패 — 차량 명의자가 본인이 아닙니다. |
| 정혼합이 최직영이 이미 승인받은 `경기12바3456` 등록 | 409 — 이미 등록된 차량 번호입니다. (A 의 한계, 7단계 끝) |
| 인증 기능 전에 다른 기사가 `경기34사5678` 을 등록해 둔 상태(미승인)에서 김지입이 등록 | 김지입이 인수 → 운송사 명의 + 김지입 배정, APPROVED (7단계 2번) |
| 위와 같은데 그 차로 진행 중인 배차가 있음 | 409 — 운행 중인 차량이라 지금은 등록할 수 없습니다. |
| 박개인이 예전에 `서울56아7890` 을 `CARGO 1.0` 으로 잘못 등록 → 재검증 | 400 — 차종 또는 톤수가 등록 정보와 다릅니다. 올바른 차종 · 톤수로 다시 등록해 주세요. → `REFRIGERATED 1.0` 으로 다시 등록하면 인수 처리, 제원 수정 + APPROVED |
| 자가용 `12가3456` 등록 | 실패 — 자가용 차량은 등록할 수 없습니다. |
| 승인 안 된 차로 수락 시도 | 400 — 요청 조건에 맞는 승인된 운행 가능 차량이 없습니다. |
| 정상 회사 화주 이화주 | APPROVED |
| 이화주물산 직원(대표자 아님)이 대표자명 "이화주" · 개업일자 `2020-03-15` 로 신청 | APPROVED (신청자 = 대표자일 필요 없음) |
| 회사 화주가 개업일자를 틀리게 입력 | REJECTED — 사업자: 개업일자가 일치하지 않습니다. |
| 승인된 회사가 다시 신청 | 409 — 이미 인증이 완료되었습니다. |
| A 가 이화주물산 번호(`4567890121`)로 회사명 "엉뚱상사" 로 잘못 가입 (인증 실패) → 이화주가 같은 번호로 가입 | 가입 성공 (409 아님) — 기존 행에 이화주 `OWNER` 소속 추가 |
| 위에서 이화주가 사업자 인증 | APPROVED — 회사명 "이화주물산" 으로, A 의 소속은 `LEFT`, 회사 전화 · 주소 비움 |
| 최직영이 인증한 뒤 누가 한빛운수 번호로 회사 화주 가입 | 409 — 이미 등록된 사업자등록번호입니다. (A 의 한계) |
