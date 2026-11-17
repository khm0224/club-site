# ver19 DB 변경 초안

> - 작성일 2026-11-17 · 기준 `dev` 브랜치 `2202455` · 상태: **회의 전 초안**.
> - **이 문서의 SQL 은 제안입니다. 어디에도 실행하지 않았습니다.** DB 접속 · 코드 수정 · git 쓰기 없음. 문법은 읽어서만 확인했습니다.
> - `00_회의요약.md` 6번(ver19 목록)과 4번 질문 2 를 실제 SQL 까지 풀어 쓴 것입니다.
> - 경로 줄임: `SQL` = `db/화물_ver18.sql`, `dbml` = `db/화물_ver18.dbml`, `패치` = `db/왕복_테스트_마이그레이션.sql`, `설명` = `docs/DB/ver18설명.md`, `BE/` = `backend/src/main/java/com/bootcamp/backend/`, `TEST/` = `backend/src/test/java/com/bootcamp/backend/`, `FE/` = `frontend/src/`. `01:109` 처럼 쓴 것은 `01_추가기능.md` 의 줄 번호입니다 (00 · 02 · 03 · 04 도 같음).
> - **확인 못 함** = 코드 · 문서로는 알 수 없는 것 (주로 공유 DB 의 실제 상태). **확인 필요** = 법 · 바깥 서비스 사실.
> - 파트: A(khm) 회원 · 인증 · 정기 / B(RedMercenary) 요청 등록 · 왕복 / C 매칭 · 화면 / D(JinHeon) 알림 · 운행 · 정산.

---

## 0. 한 줄 요약

ver19 는 **이미 쓰고 있는 것 2개를 파일에 맞추고(왕복 패치 · 포장 종류 10개), 새 테이블 2개(`reports` · `user_sanctions`)를 더하는 것**이 본체입니다. 전부 "더하기"라서 지금 코드는 ver19 DB 에서도 그대로 켜집니다 → **DB 를 먼저 적용하고 코드는 나중에** 합치면 됩니다. 면허 번호 비우기(확인 필요)는 ver19 에 넣지 않아도 나중에 막히지 않습니다.

---

## 1. 지금 상태

### 1-1. ver18 에 든 것

| 종류 | 수 | 근거 |
|---|---|---|
| 테이블 | 27 | `SQL:6`, 이번에 센 값도 27 (`CREATE TABLE`) |
| CHECK (`chk_…`) | 142 | `SQL:6`, 센 값 142 |
| 외래키 | 79 | `SQL:6`, 센 값 79 |
| 부분 UNIQUE (WHERE 붙은 것) | 13 | `SQL:1181-1196` |
| `lower(email)` UNIQUE | 1 | `SQL:628` |

- `SQL` 은 dbml 을 도구(@dbml/core 10.3.1)로 뽑은 결과에 부분 UNIQUE 13개를 손으로 붙인 파일입니다 (`SQL:3-5`). "직접 고치지 말고 dbml 을 고쳐 다시 만든다"가 규칙입니다 (`SQL:8`).
- 새(빈) DB 에 한 번만 실행하는 파일입니다 (`SQL:9`, `dbml:1131`). 이미 있는 DB 를 고치는 파일은 지금까지 `패치` 하나뿐입니다.

### 1-2. 왕복 패치에 든 것 (`패치`, 2026-11-13 커밋 `8056259`)

| # | 바꾸는 것 | 줄 |
|---|---|---|
| 1 | `shipments.return_at` 칸 추가 (지금 안 씀, NULL 유지) | `패치:4-5` `:63-64` |
| 2 | `shipment_cargo_items.returns_to_origin` 칸 추가 (NOT NULL, 기본 false) | `패치:10-11` |
| 3 | CHECK 추가 `chk_cargo_item_return_route` | `패치:13-18` |
| 4 | 운행 역할에 `RETURN` 허용: CHECK 3개를 지우고 다시 만듦 | `패치:24-50` |
| 5 | 부분 UNIQUE 추가 `ux_assignment_return_execution` | `패치:52-54` |
| 6 | CHECK 삭제 `chk_shipment_round_trip_return` (왕복이면 도착 좌표 = 출발 좌표) | `패치:57-58` |
| 7 | 칸 설명 3개 | `패치:20-21` `:60-64` |

- 결과: 테이블 27 · CHECK 142 (+1, −1) · 외래키 79 · **부분 UNIQUE 14**. 테스트가 이 숫자를 확인합니다 (`TEST/Ver18SchemaTest.java:17` `:24-27`).
- **패치에는 따로 쓴 확인 구문이 없습니다.** 한 트랜잭션(`패치:1` `:66`)이고, 두 번 실행하면 첫 `ADD COLUMN` 에서 실패해 전부 취소되는 것이 유일한 안전장치입니다. 3번의 제안 SQL 은 확인 구문을 직접 넣었습니다.

### 1-3. 서로 어긋난 곳

**가. 구조: `SQL` · `dbml` ↔ `패치` ↔ 엔티티**

| # | 무엇 | 옛 내용이 남은 곳 | 실제 (패치 · 코드) |
|---|---|---|---|
| 1 | 왕복 좌표 규칙 | `SQL:324` `:842`, `dbml:349` `:442` `:770-771` `:1194`, `설명:656` `:673` `:697-698` `:761`, `docs/기획/운송시나리오.md:140-147`, 주석 `BE/request/entity/Shipment.java:159` | 삭제됨 (`패치:57-58`). 테스트도 "없어야 한다"고 확인 (`TEST/Ver18SchemaTest.java:39-40`) |
| 2 | `returns_to_origin` 칸 | `SQL:453-468`, `dbml:778-803`, `설명` 에 없음 (검색 0건) | 엔티티가 씀 (`BE/request/entity/ShipmentCargoItem.java:70-71`) |
| 3 | `return_at` 칸 | `SQL` · `dbml` 에 없음 | DB 에만 있음. 엔티티 · 화면에서 쓰는 곳 0건, 테스트만 있는지 확인 (`TEST/Ver18SchemaTest.java:36-38`) |
| 4 | 운행 역할 `RETURN` | `SQL:482-485` `:954`, `dbml:815` `:831-834`, `설명:1040` `:1067-1070`, 주석 `BE/assignment/entity/ShipmentStopExecution.java:28-29` | 코드 값 4개 (`BE/assignment/entity/VisitRole.java:8`), `패치:29-50` |
| 5 | 부분 UNIQUE 개수 | "13개": `SQL:6` `:1182`, `dbml:942-945`, `설명:28` `:1571`, `docs/기획/2차_내용.md:222` `:225` | 14개 (`패치:52-54`, `TEST/Ver18SchemaTest.java:27`) |
| 6 | `delivery_due_at` 뜻 | "도착 기한" (`dbml:411`) | "편도는 납품 기한, 왕복은 출발지 복귀 기한" (`패치:60-61`) |

**나. 값 목록: 코드 enum ↔ DB CHECK**

| # | 무엇 | 코드 | DB · 문서 |
|---|---|---|---|
| 7 | **포장 종류 10개 ↔ 4개** | 10개: `BE/request/entity/PackagingType.java:5-14`, `FE/utils/format.js:90-101` (2026-11-12 커밋 `2f53d27`) | 4개: `SQL:344` `:466` `:864` `:948`, `dbml:390` `:462` `:785` `:800` `:1165` `:1168`, `설명:657` `:706` `:781` `:857` `:869` `:892`. 주석도 "4개 값" (`ShipmentCargoItem.java:54`) |

- 지금 "묶음 · 포대 · 톤백 · 드럼통 · 롤 · 목재 상자"를 고르면 DB 가 거절하고, 화면에는 "입력값이 정해진 규칙에 맞지 않습니다." 400 이 나옵니다 (`BE/common/exception/GlobalExceptionHandler.java:94-104`). 코드로 읽은 결과이고 실행해 보지는 않았습니다.
- 테스트는 `PALLET` · `BOX` 만 써서 이 문제를 못 잡습니다 (`TEST/` 검색: 다른 포장 값 0건).
- **나머지 enum 은 전부 맞습니다.** 백엔드 enum 46개를 `SQL` 의 CHECK 값 목록과 스크립트로 대조했습니다. 38개는 값이 똑같은 CHECK 가 있고, 6개는 DB 에 저장하지 않는 값입니다 (화면 역할 · 심사 결과용: `UserType`, `WorkType`, `CheckItem`, `Source`, `ScreenStatus`, `LicenseStatus`). 남는 2개가 포장(#7)과 운행 역할(#4, 패치로 해결)입니다.

**다. 칸: 엔티티 ↔ `SQL` (+ 패치)**

- 엔티티 26개 + `company_member_roles`(`CompanyMember` 의 묶음 칸) = 테이블 27개. 일회용 스크립트로 **칸 이름 · NOT NULL · 글자 길이**를 대조했습니다. 차이는 #3 의 `return_at` 1건뿐입니다 (DB 에만 있음).
- 숫자 자릿수 · 기본값은 대조하지 않았습니다. `./gradlew test` 도 이번에 돌리지 않았습니다.

**라. 환경 · 기록**

| # | 무엇 | 근거 | 영향 |
|---|---|---|---|
| 8 | 로컬 Docker DB 에는 패치가 안 들어감 | `docker-compose.yml:23-24` (ver18 + 시드만) | 엔티티가 `returns_to_origin` 을 찾으므로 서버가 구조 확인(`backend/src/main/resources/application.properties:14`)에서 멈출 것으로 보임. 실행 확인 안 함 |
| 9 | 안내 문서도 ver18 + 시드만 넣으라고 함 | `docs/테스트/postman테스트.md:15-16` | 새로 따라 하는 사람은 #8 과 같은 상태가 됨 |
| 10 | 테스트 DB 만 3개 파일을 다 넣음 (ver18 → 시드 → 패치 순서) | `TEST/support/Ver18Database.java:30-32` (설명 주석 `:16` 은 패치를 안 적음) | 테스트는 통과하지만 로컬 · 문서와 다른 DB 를 봄 |
| 11 | **공유 DB 기록이 ver18 에서 멈춤** | "ver18 + 시드 적용 (2026-11-09)" (`docs/기획/2차_내용.md:224`). 패치를 공유 DB 에 넣었다는 기록, 포장 CHECK 를 고쳤다는 기록은 `docs/` 어디에도 없음 (`docs/README.md:23` `:42` 는 파일이 있다는 말뿐) | **확인 못 함.** 팀 서버가 공유 DB 에서 켜지고 있다면 패치는 들어간 것으로 추정. 포장 CHECK 는 모름 |

**마. 01 의 새 테이블 초안에서 고칠 곳** (ver19 dbml 에 옮길 때)

- `01:402` 는 "영구 정지는 한 사람에 1건"을 dbml 의 `indexes { }` 안에 `[unique]` 로 적고 WHERE 를 메모로만 달았습니다. dbml 은 WHERE 를 표현하지 못하므로(`SQL:5`), 이대로 뽑으면 **"한 사람에 제재 1건만"** 이 되어 경고 뒤 정지를 줄 수 없게 됩니다. 다른 13개처럼 dbml 주석 + SQL 끝에 붙이는 방식으로 옮겨야 합니다.
- `01:362` 의 "같은 운송에 1번"은 (신고한 사람, **요청**) 기준입니다. 수락한 배차도 출발 전에는 취소되고 요청이 다시 열립니다 (`BE/assignment/entity/ShipmentAssignment.java:231-237`). 그러면 한 요청에 기사가 두 명 거쳐 갈 수 있어, 화주가 **두 번째 기사를 신고하지 못합니다.** → 5번 질문 3.

---

## 2. ver19 항목 표

필수 = ver19 본체 (`00:131-132`). 선택 = 넣어도 되고 빼도 되는 것. 보류 = 이번에 안 넣는 것.

| ID | 항목 | 필수/선택/보류 | 출처 문서 · ID | 테이블 · 칸 · 제약 | 기존 데이터 영향 | 엔티티 · 테스트 영향 |
|---|---|---|---|---|---|---|
| **V1** | 왕복 패치를 ver19 파일에 합침 | **필수** | 01 Q1 (`01:109` `:472-477`), `00:131` | 1-2 표 그대로. DB 는 이미 이 상태(추정)라 **공유 DB 에서 실행할 SQL 은 없음**. dbml · SQL · 문서만 고침 | 없음 | 엔티티 변경 없음. 주석 2곳(`Shipment.java:159`, `ShipmentStopExecution.java:28-29`). `Ver18Database.java:30-32` 가 파일 2개만 읽게, `Ver18SchemaTest.java:17` `:24-27` 숫자 |
| **V2** | 포장 종류 CHECK 를 10개로 | **필수** | 01 Q1 (`01:76` `:109`) | `shipments.chk_shipment_packaging_type`, `shipment_cargo_items.chk_cargo_item_quantity_unit` 를 지우고 10개 값으로 다시 만듦. 칸 설명 2개 | 없음 (허용 값이 늘기만 함). 목록 밖 값이 이미 있으면 적용이 멈춤 → 미리 조회 | 엔티티 변경 없음. 주석 `ShipmentCargoItem.java:54`. **테스트 추가**: 포장 "묶음"으로 등록 → 201 (`01:476`) |
| **V3** | `reports` 테이블 | **필수** | 01 C1 (`01:347-379`), 02 SD4 (`02:533-539`) | 칸 12개 · CHECK 5개 · 외래키 4개 · UNIQUE 1개 · 인덱스 2개. 01 과 다른 곳 2가지: ① "한 번만"의 기준 (5번 질문 3) ② `status` 기본값 `RECEIVED` 추가 | 없음 (새 테이블) | 새 엔티티 `Report` + enum 2개 (D). 엔티티는 C1 PR 에서. 테스트는 `01:436`, `02:540` |
| **V4** | `user_sanctions` 테이블 | **필수** | 01 C1 (`01:382-418`), 02 SD3 (`02:446`: "추가 칸 없음"), 02 SD5 (`02:547`) | 칸 16개 · CHECK 6개 · 외래키 4개 · 인덱스 1개 · 부분 UNIQUE 1개 (`ux_sanction_active_ban`, 1-3 마 참고) | 없음 (새 테이블). `users.status` 는 안 건드림 | 새 엔티티 `UserSanction` + enum 1개 (A). 테스트는 `01:436`, `02:452-459` |
| S1 | `shipments.distance_source` | 선택 (**추천: 넣음**) | 01 B1 (`01:236`), 02 SD6 (`02:498`), 04 D-20 (`04:724`) | `varchar(20)` NULL 허용 + CHECK `chk_shipment_distance_source` (`ROAD` / `ESTIMATED`). 칸 설명 | 기존 요청은 NULL = "ver19 전에 등록, 출처 모름". 화면은 꼬리 글 없이 표시 (`04:724`) | `Shipment` 에 칸 + enum (B). 정기 복사(`Shipment.java:401-433`)에 한 줄. `distance_km` 설명(`dbml:405`)도 고침 |
| S2 | `shipments.fare_breakdown` (요금 구성 저장) | 선택 | 01 Q5 (`01:115` `:489-491`) | `text` NULL 허용. 등록 때 계산한 구성 9개 값(`BE/request/service/FeeCalculator.java:34-35`)을 JSON 글자로 | 기존 요청은 NULL → 화면은 지금처럼 다시 계산 | `Shipment` 에 칸 (B). 상세 응답에 구성 추가 |
| S3 | `settlements.handled_by_user_id` (정산 처리자) | 선택 | 02 SD5 (`02:548`), 02 질문 10 (`02:830`) | `bigint` NULL 허용 + 외래키 → `users`. "마지막으로 처리한 관리자" 1칸 | 기존 정산은 NULL | `BE/settlement/entity/Settlement.java` 에 칸, 관리자 API 가 로그인한 관리자를 넘김 (D, `02:550`) |
| S4 | `shipments.return_at` 빼기 | 선택 | 01 질문 11 (`01:611`: "쓸 계획이 없으면 뺌") | `DROP COLUMN` | 값이 있으면 사라짐. 지금은 전부 NULL 이어야 함 (`패치:63-64`) → 미리 조회 | 엔티티 없음. `Ver18SchemaTest.java:36-38` 을 "없어야 한다"로 |
| S5 | 자기 자신 제재 금지 CHECK | 선택 (이 문서의 제안) | 02 SD3 (`02:441`) | `user_sanctions.chk_sanction_not_self` (`user_id <> created_by_user_id`). 평가 · 차단과 같은 모양 (`SQL:614` `:624`) | 없음 | 서버 검사는 그대로 필요 ("다른 관리자 제재 금지"는 DB 로 못 막음) |
| H1 | 탈퇴 때 면허 번호를 비울 수 있게 제약 고치기 | **보류 (확인 필요)** | 02 SD20 (`02:779` `:784`), 02 질문 16 (`02:836`), `00:136` | 아래 2-1. **`drivers` 는 제약을 안 고쳐도 비울 수 있음.** `driver_applications` 만 걸림 | — | — |
| H2 | 기존 테이블에 인덱스 추가 | 보류 (안 넣음) | 03 OA12 (`03:66-69` `:178`), 03 질문 A3 (`03:568`) | 후보 8칸. 지금 데이터로는 효과를 잴 수 없음 | — | 새 테이블 2개의 인덱스는 테이블 설계의 일부라 V3 · V4 에 포함 |
| H3 | 하차 사진 칸 | 보류 (P2) | 01 X2 (`01:137`), `00:138` | — | — | — |
| H4 | 신고 사진 `report_attachments` | 보류 | `01:423` (A1 저장 부품 뒤에) | — | — | — |
| H5 | 알림 종류 추가 | 보류 (안 함) | `01:340`, 01 질문 12 (`01:612`) | 있는 `NOTICE` 사용 → `chk_notification_type`(`SQL:597`) 그대로 | — | — |

- 프로필 사진 · 서류 사진은 있는 칸을 씁니다. DB 변경 없음 (`00:140`).

### 2-1. H1 을 따져 본 결과 (면허 번호)

| 테이블 | 지금 제약 | 탈퇴 때 비우려면 |
|---|---|---|
| `drivers` | 승인(`APPROVED`)이면 면허 번호 · 유효기간 · 자격 번호 필수 (`SQL:60`) | **DB 변경 없이 됨.** 탈퇴 때 인증 상태를 `NOT_APPROVED` 로 내리고 세 칸을 비우면 제약에 안 걸림. 지금 탈퇴는 운행만 끄고 승인 상태 · 번호를 그대로 둠 (`BE/user/service/WithdrawalService.java:88`) |
| `driver_applications` | 제출 · 승인된 신청서는 면허 번호 · 유효기간 필수 (`SQL:140`). 자격 번호는 제약 없음 | ① 번호 자리에 "삭제됨" 같은 가림 글자를 넣음 → **DB 변경 없음** ② 진짜 NULL 로 비우려면 칸 1개(`personal_data_cleared_at`) + CHECK 완화가 필요 → DB 변경 |

- 같이 나온 문제 (DB 변경과 무관): 탈퇴한 기사가 승인 상태와 번호를 그대로 가지고 있어서, **같은 면허로 새로 가입한 사람이 "다른 계정에서 이미 인증된 면허번호입니다"로 막힙니다** (`BE/verification/service/DriverVerificationServiceImpl.java:140-143` `:150-153`, 조회 `BE/user/repository/DriverRepository.java:36-41`). 코드로 읽은 결과입니다. 02 의 테스트 항목(`02:786`)과 같은 내용이고, 탈퇴 때 인증 상태를 내리면 같이 풀립니다.
- 결론: **법 확인이 어떻게 나와도 ①로 가면 ver19 가 필요 없습니다.** 그래서 ver19 에서 뺐습니다. 법 쪽 질문은 5번 질문 7.

---

## 3. 제안 SQL

> ## ⚠ 적용 금지 — 회의 합의 뒤
> 아래는 전부 **초안**입니다. 한 번도 실행하지 않았습니다. PR 을 만드는 사람이 먼저 테스트용 DB · 로컬 Docker DB 에서 돌려 본 뒤에만 공유 DB 에 씁니다.

### 3-1. 마이그레이션 스크립트 (필수 V1~V4)

- 파일 이름 제안: `db/ver18_to_ver19.sql`. **이미 데이터가 있는 DB**(공유 DB)용입니다. 새(빈) DB 는 3-3 의 `화물_ver19.sql` 을 씁니다.
- 한 트랜잭션입니다. 중간에 하나라도 실패하면 전부 취소됩니다.
- 순서: 시작 확인 → 포장 CHECK → `reports` → `user_sanctions` → (선택 블록 자리) → 칸 설명 → 끝 확인.

```sql
-- =====================================================================
-- ver18_to_ver19.sql   ★ 제안 초안 · 적용 금지 - 회의 합의 뒤 ★
-- 대상: "ver18 + 왕복 패치"가 들어간 DB 를 ver19 로 올림 (공유 DB)
-- 새(빈) DB 에는 쓰지 않음 → db/화물_ver19.sql
-- 실행 예: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/ver18_to_ver19.sql
-- 한 번만 실행. 두 번째 실행은 [확인 0] 에서 멈추고 아무것도 안 바뀜.
-- =====================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';        -- 다른 접속이 잠그고 있으면 5초 뒤 포기 (전체 취소)
SET LOCAL statement_timeout = '60s';

-- ---------------------------------------------------------------------
-- [확인 0] 시작 상태가 "ver18 + 왕복 패치" 인가. 아니면 멈춤.
-- ---------------------------------------------------------------------
DO $$
DECLARE
  v_tables int; v_checks int; v_fks int; v_partial int;
BEGIN
  IF to_regclass('public.reports') IS NOT NULL
     OR to_regclass('public.user_sanctions') IS NOT NULL THEN
    RAISE EXCEPTION 'ver19 가 이미 들어간 DB 입니다 (reports / user_sanctions 있음).';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'shipment_cargo_items'
                    AND column_name = 'returns_to_origin') THEN
    RAISE EXCEPTION '왕복 패치가 없는 DB 입니다. 로컬 DB 라면 화물_ver19.sql 로 새로 만드세요.';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_constraint
              WHERE conrelid = 'public.shipments'::regclass
                AND conname = 'chk_shipment_round_trip_return') THEN
    RAISE EXCEPTION '왕복 패치가 반만 들어간 DB 입니다 (chk_shipment_round_trip_return 남음).';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_indexes
                  WHERE schemaname = 'public' AND indexname = 'ux_assignment_return_execution') THEN
    RAISE EXCEPTION '왕복 패치가 반만 들어간 DB 입니다 (ux_assignment_return_execution 없음).';
  END IF;

  -- 누가 손으로 고친 것이 있는지: Ver18SchemaTest 와 같은 방법으로 셈
  SELECT count(*) INTO v_tables FROM information_schema.tables
   WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
  SELECT count(*) INTO v_checks FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
   WHERE n.nspname = 'public' AND c.contype = 'c' AND c.conname LIKE 'chk\_%';
  SELECT count(*) INTO v_fks FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
   WHERE n.nspname = 'public' AND c.contype = 'f';
  SELECT count(*) INTO v_partial FROM pg_indexes
   WHERE schemaname = 'public' AND indexdef LIKE 'CREATE UNIQUE INDEX%WHERE%';

  IF v_tables <> 27 OR v_checks <> 142 OR v_fks <> 79 OR v_partial <> 14 THEN
    RAISE EXCEPTION '시작 상태가 다릅니다: 테이블 % · CHECK % · FK % · 부분 UNIQUE % (기대 27 · 142 · 79 · 14)',
      v_tables, v_checks, v_fks, v_partial;
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- [V2] 포장 종류 4개 → 10개 (PackagingType.java 의 순서 그대로)
--      기존 값 4개는 새 목록에 다 들어 있음. 목록 밖 값이 있으면 멈춤.
-- ---------------------------------------------------------------------
DO $$
DECLARE
  v_bad bigint;
BEGIN
  SELECT (SELECT count(*) FROM public.shipments
           WHERE cargo_packaging_type NOT IN
             ('PALLET', 'BOX', 'BUNDLE', 'SACK', 'TON_BAG', 'DRUM', 'ROLL', 'CRATE', 'UNPACKED', 'OTHER'))
       + (SELECT count(*) FROM public.shipment_cargo_items
           WHERE quantity_unit NOT IN
             ('PALLET', 'BOX', 'BUNDLE', 'SACK', 'TON_BAG', 'DRUM', 'ROLL', 'CRATE', 'UNPACKED', 'OTHER'))
    INTO v_bad;
  IF v_bad > 0 THEN
    RAISE EXCEPTION '포장 값이 10개 목록 밖인 행이 % 건 있습니다. 먼저 확인하세요.', v_bad;
  END IF;
END $$;

-- 누가 손으로 이미 고쳤어도 같은 결과가 되도록 IF EXISTS 로 지우고 다시 만듦
ALTER TABLE public.shipments
    DROP CONSTRAINT IF EXISTS chk_shipment_packaging_type;
ALTER TABLE public.shipments
    ADD CONSTRAINT chk_shipment_packaging_type
    CHECK (cargo_packaging_type IN
      ('PALLET', 'BOX', 'BUNDLE', 'SACK', 'TON_BAG', 'DRUM', 'ROLL', 'CRATE', 'UNPACKED', 'OTHER'));

ALTER TABLE public.shipment_cargo_items
    DROP CONSTRAINT IF EXISTS chk_cargo_item_quantity_unit;
ALTER TABLE public.shipment_cargo_items
    ADD CONSTRAINT chk_cargo_item_quantity_unit
    CHECK (quantity_unit IN
      ('PALLET', 'BOX', 'BUNDLE', 'SACK', 'TON_BAG', 'DRUM', 'ROLL', 'CRATE', 'UNPACKED', 'OTHER'));

-- ---------------------------------------------------------------------
-- [V3] 신고 reports (01 C1, 02 SD4)
--      운송 1건(배차)에 대해 상대를 신고. 신고당한 사람은 서버가 채움.
-- ---------------------------------------------------------------------
CREATE TABLE "reports" (
  "report_id" BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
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

-- 같은 배차를 한 사람이 1번만. 01 은 (reporter_user_id, shipment_id) 였음 → 5번 질문 3
CREATE UNIQUE INDEX "ux_report_once" ON "reports" ("reporter_user_id", "shipment_assignment_id");
CREATE INDEX ON "reports" ("status", "created_at");
CREATE INDEX ON "reports" ("reported_user_id", "created_at");

ALTER TABLE "reports" ADD FOREIGN KEY ("reporter_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE "reports" ADD FOREIGN KEY ("reported_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE "reports" ADD FOREIGN KEY ("handled_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
-- 배차와 요청이 서로 맞는 짝인지까지 DB 가 확인 (평가 ratings 와 같은 방식, SQL:1170)
ALTER TABLE "reports" ADD FOREIGN KEY ("shipment_assignment_id", "shipment_id") REFERENCES "shipment_assignments" ("shipment_assignment_id", "shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

-- ---------------------------------------------------------------------
-- [V4] 제재 user_sanctions (01 C1, 02 SD3 · SD5)
--      WARNING 경고 / SUSPENSION 일시 정지(끝나는 날 필수) / BAN 영구 정지
--      줄을 지우거나 고치지 않고, 취소는 revoked_* 칸으로.
-- ---------------------------------------------------------------------
CREATE TABLE "user_sanctions" (
  "sanction_id" BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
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

-- "지금 일시 정지 중인가" 조회용 (02 SD3)
CREATE INDEX ON "user_sanctions" ("user_id", "sanction_type", "ends_at");

ALTER TABLE "user_sanctions" ADD FOREIGN KEY ("user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE "user_sanctions" ADD FOREIGN KEY ("report_id") REFERENCES "reports" ("report_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE "user_sanctions" ADD FOREIGN KEY ("created_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE "user_sanctions" ADD FOREIGN KEY ("revoked_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

-- 유효한 영구 정지는 한 사람에 1건. dbml 로 표현 못 하는 부분 UNIQUE (15번째)
CREATE UNIQUE INDEX ux_sanction_active_ban ON user_sanctions (user_id) WHERE sanction_type = 'BAN' AND revoked_at IS NULL;

-- ---------------------------------------------------------------------
-- ▼ 선택 블록 자리 (3-2 에서 회의가 고른 것만 여기에 넣음)
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- [V1 · V2] 칸 설명을 ver19 dbml 의 note 와 같은 글자로
--           (문구는 dbml 을 고친 뒤 화물_ver19.sql 에서 그대로 복사)
-- ---------------------------------------------------------------------
COMMENT ON COLUMN public.shipments.trip_type IS
    'ONE_WAY(편도, 기본) / ROUND_TRIP(왕복: delivery_* 는 납품지, 복귀 위치는 pickup_* 의 출발지)';
COMMENT ON COLUMN public.shipments.cargo_packaging_type IS
    '포장 형태: PALLET / BOX / BUNDLE / SACK / TON_BAG / DRUM / ROLL / CRATE / UNPACKED / OTHER';
COMMENT ON COLUMN public.shipment_cargo_items.quantity_unit IS
    'PALLET / BOX / BUNDLE / SACK / TON_BAG / DRUM / ROLL / CRATE / UNPACKED / OTHER. shipments.cargo_packaging_type과 같은 값';
COMMENT ON COLUMN public.shipment_stop_executions.visit_role IS
    'PICKUP / STOP / DELIVERY / RETURN';
COMMENT ON COLUMN public.shipment_stop_executions.stop_id IS
    'STOP일 때 경유지. 최초 상차 / 최종 하차 / 복귀는 NULL';
-- 새 테이블 2개의 칸 설명도 화물_ver19.sql 의 COMMENT 줄을 여기에 복사

-- ---------------------------------------------------------------------
-- [확인 9] 끝 상태. 숫자가 다르면 전부 취소.
--          선택 블록을 넣었으면 3-2 표의 숫자만큼 기대값을 고침.
-- ---------------------------------------------------------------------
DO $$
DECLARE
  v_tables int; v_checks int; v_fks int; v_partial int;
BEGIN
  SELECT count(*) INTO v_tables FROM information_schema.tables
   WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
  SELECT count(*) INTO v_checks FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
   WHERE n.nspname = 'public' AND c.contype = 'c' AND c.conname LIKE 'chk\_%';
  SELECT count(*) INTO v_fks FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
   WHERE n.nspname = 'public' AND c.contype = 'f';
  SELECT count(*) INTO v_partial FROM pg_indexes
   WHERE schemaname = 'public' AND indexdef LIKE 'CREATE UNIQUE INDEX%WHERE%';

  IF v_tables <> 29 OR v_checks <> 153 OR v_fks <> 87 OR v_partial <> 15 THEN
    RAISE EXCEPTION '끝 상태가 다릅니다: 테이블 % · CHECK % · FK % · 부분 UNIQUE % (기대 29 · 153 · 87 · 15)',
      v_tables, v_checks, v_fks, v_partial;
  END IF;
END $$;

COMMIT;
```

**숫자가 나온 방법** (필수만 넣었을 때)

| | 시작 (ver18 + 패치) | 더하는 것 | 끝 (ver19) |
|---|---|---|---|
| 테이블 | 27 | `reports`, `user_sanctions` | **29** |
| CHECK | 142 | `reports` 5 + `user_sanctions` 6 (포장 2개는 지우고 다시 만들어 그대로) | **153** |
| 외래키 | 79 | 4 + 4 | **87** |
| 부분 UNIQUE | 14 | `ux_sanction_active_ban` | **15** |
| `lower(email)` UNIQUE | 1 | — | 1 |

### 3-2. 선택 블록 (회의가 고른 것만 3-1 의 "선택 블록 자리"에)

| 블록 | 넣으면 끝 확인 숫자 |
|---|---|
| S1 `distance_source` | CHECK +1 |
| S2 `fare_breakdown` | 그대로 |
| S3 정산 처리자 | 외래키 +1 |
| S4 `return_at` 빼기 | 그대로 |
| S5 자기 제재 금지 | CHECK +1 |

```sql
-- ★ 제안 초안 · 적용 금지 - 회의 합의 뒤 ★

-- [S1] 거리 출처 (01 B1, 02 SD6, 04 D-20). NULL = ver19 전에 등록해 출처를 모름
ALTER TABLE public.shipments
    ADD COLUMN distance_source varchar(20);
ALTER TABLE public.shipments
    ADD CONSTRAINT chk_shipment_distance_source
    CHECK (distance_source IS NULL OR distance_source IN ('ROAD', 'ESTIMATED'));
COMMENT ON COLUMN public.shipments.distance_source IS
    '거리 출처: ROAD(지도 API 도로 거리) / ESTIMATED(직선 × 1.3 추정). NULL = ver19 이전 요청';

-- [S2] 등록 때의 요금 구성 (01 Q5). FeeCalculator.Breakdown 의 9개 값을 JSON 글자로
ALTER TABLE public.shipments
    ADD COLUMN fare_breakdown text;
COMMENT ON COLUMN public.shipments.fare_breakdown IS
    '등록 시점의 요금 구성(JSON 글자). NULL 이면 화면이 지금 요금표로 다시 계산';

-- [S3] 정산을 마지막으로 처리한 관리자 (02 SD5)
ALTER TABLE public.settlements
    ADD COLUMN handled_by_user_id bigint;
ALTER TABLE "settlements" ADD FOREIGN KEY ("handled_by_user_id") REFERENCES "users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
COMMENT ON COLUMN public.settlements.handled_by_user_id IS
    '마지막으로 처리한 관리자 (운임 수정 · 확정 · 지급 · 보류 · 취소). NULL = 아직 관리자 작업 없음';

-- [S4] 안 쓰는 return_at 빼기 (01 질문 11). 값이 하나라도 있으면 멈춤
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.shipments WHERE return_at IS NOT NULL) THEN
    RAISE EXCEPTION 'return_at 에 값이 있습니다. 쓰는 곳이 있는지 B 에게 확인하세요.';
  END IF;
END $$;
ALTER TABLE public.shipments
    DROP COLUMN return_at;

-- [S5] 관리자가 자기 자신을 제재할 수 없음 (02 SD3)
ALTER TABLE public.user_sanctions
    ADD CONSTRAINT chk_sanction_not_self
    CHECK (user_id <> created_by_user_id);
```

### 3-3. `SQL` + `패치` 를 `db/화물_ver19.sql` 하나로 만드는 방법

지금 규칙(`SQL:8`, `docs/협업/git규칙.md:130`) 그대로입니다: **dbml 을 고치고 → SQL 을 다시 뽑고 → 시드를 맞춥니다.** `SQL` 과 `패치` 를 손으로 이어 붙이지 않습니다.

**① `db/화물_ver19.dbml` (ver18 을 복사해서 고침)**

| 고칠 곳 | 내용 |
|---|---|
| `dbml:442` | `chk_shipment_round_trip_return` 삭제 |
| `dbml:349` `:770-771` | 왕복 설명을 새 모델로 (납품지 = `delivery_*`, 복귀 = `pickup_*`) |
| `dbml:411` | `delivery_due_at` 설명을 `패치:60-61` 과 같은 글자로 |
| `shipments` | `return_at` 추가 (S4 를 고르면 넣지 않음). 선택 칸 S1 · S2 |
| `dbml:778-803` | `returns_to_origin boolean [not null, default: false]` + `chk_cargo_item_return_route` (`패치:13-18`) |
| `dbml:390` `:462` `:785` `:800` | 포장 10개 값 |
| `dbml:815` `:831` `:832` `:834` | `RETURN` 을 넣은 CHECK 3개와 설명 (`패치:29-50`) |
| `dbml:942-945` 근처 | 부분 UNIQUE 주석에 2줄 추가: `ux_assignment_return_execution`, `ux_sanction_active_ban` → 모두 15줄 |
| 맨 끝 | 새 테이블 2개 (`01:345-419` 를 옮기되 1-3 마의 두 곳을 고침). `dbml:1133` 처럼 "ver19 변경" 메모 묶음 추가 |
| `dbml:405` | `distance_km` 설명의 "직선거리 × 1.3, 직접 입력" 문구 (B1 이 정해지면) |

**② `db/화물_ver19.sql`**

- ver18 때와 같은 도구 · 같은 방법으로 뽑습니다 (`SQL:4`). 맨 끝에 부분 UNIQUE **15개**를 붙입니다 (`SQL:1181-1196` 과 같은 자리).
- 머리말 숫자: 테이블 29 · CHECK 153 · 외래키 87 · 부분 UNIQUE 15 · `lower(email)` UNIQUE 1 (선택 블록에 따라 3-2 표만큼 달라짐).
- 뽑은 뒤 3-1 의 `reports` · `user_sanctions` 구간과 칸 설명을 **이 파일에서 복사해** 마이그레이션에 넣습니다. 손으로 따로 쓰면 두 길의 결과가 달라집니다.

**③ `db/화물_ver19_seed.sql`**

- ver18 시드는 `users` · `companies` · `drivers` · 소속 · 인증 신청 · 차량 · `shipments` · 배차 · 이력 · 알림만 넣습니다 (`db/화물_ver18_seed.sql:28-229`). 왕복 · 화물 항목 · 경유지는 없고 포장 값은 `PALLET` · `UNPACKED` · `BOX` 뿐입니다 (`:143-167`).
- → 머리말만 고치면 ver19 에 그대로 들어갈 것으로 보입니다 (읽어서 판단, 실행 안 함).
- 넣으면 좋은 것 (작은 결정, 5번 질문 8): 신고 1건 · 경고 1건 (관리자 화면 시연용), 왕복 요청 1건.

**④ 로컬 Docker DB**

- `docker-compose.yml:23-24` 가 `화물_ver19.sql` · `화물_ver19_seed.sql` 을 읽게 바꿉니다.
- Docker 의 처음 실행 스크립트는 **빈 저장 공간에서만** 돕니다. 이미 쓰던 사람은 `docker compose down -v` 뒤 다시 켜야 합니다 (`docker-compose.yml:4`). 저장 공간 이름(`:22` `:27`)을 새 이름으로 바꾸면 옛 구조가 남는 실수가 없습니다.
- DB 이름 `hwamul_ver18` (`:16`)을 바꾸면 각자의 접속 주소 환경변수도 바뀝니다 → 담당자가 정하고 단톡에 알림.

**⑤ 테스트용 내장 DB**

- `TEST/support/Ver18Database.java:30-32` → `화물_ver19.sql` · `화물_ver19_seed.sql` 두 개만 읽게 (패치 줄 삭제).
- `TEST/Ver18SchemaTest.java:17` `:24-27` 의 숫자를 ver19 로. 새 테이블 · 새 부분 UNIQUE 확인 추가. `:36-38` 은 S4 에 따라.
- **클래스 이름(`Ver18Database` · `Ver18SpringTest`)은 이번에 바꾸지 않는 것을 제안합니다.** 테스트 파일 40개가 이 이름을 씁니다. 3차 중에 바꾸면 모든 파트의 브랜치와 충돌합니다.
- **두 길이 같은 DB 를 만드는지 확인하는 테스트 1개를 제안합니다**: (가) `화물_ver19.sql` 로 만든 DB 와 (나) `SQL` + 시드 + `패치` + `ver18_to_ver19.sql` 로 만든 DB 의 칸 목록 · 제약 정의 · 인덱스 정의를 비교. 이 테스트가 있어야 "공유 DB = ver19 파일"이라고 말할 수 있습니다. 그래서 **ver18 파일 3개와 패치는 공유 DB 적용이 끝날 때까지 지우지 않습니다.**

**⑥ 같이 고칠 문서** (`docs/협업/git규칙.md:131`, `docs/기획/2차_내용.md:886`)

- `docs/DB/ver18설명.md` → ver19 설명 (1-3 표의 `설명:` 줄 전부 + 새 테이블 2개), `docs/기획/운송시나리오.md:140-147`, `docs/기획/2차_내용.md`, `docs/기획/수정_단순.md`, `docs/README.md:23` `:42`, `docs/테스트/postman테스트.md:15-16` `:28`, `backend/build.gradle:38` 주석.

---

## 4. 적용 순서와 확인

### 4-1. 누가 · 언제

| # | 할 일 | 누가 | 언제 |
|---|---|---|---|
| 1 | 범위 합의 (5번 질문) | 전원 | 회의 |
| 2 | **공유 DB 미리 확인** (아래 조회 5개, 읽기만) | 적용 담당 | 합의 직후, PR 을 쓰기 전. 결과가 예상과 다르면 스크립트가 달라짐 |
| 3 | PR `db: ver19 …` — dbml · SQL · 시드 · 마이그레이션 · docker-compose · 테스트 · 문서. **엔티티 변경은 넣지 않음** | B 주도 (`00:51`) | 2번 뒤 |
| 4 | 리뷰 + `./gradlew test` | 전원 | — |
| 5 | `dev` 에 합침 | — | — |
| 6 | 백업 → 적용 → 확인 (4-2 ~ 4-3) | **적용 담당 1명** + 화면을 같이 보는 1명 | 비밀값을 바꾼 뒤(`00:164` 의 첫날 일), C1 · B1 의 엔티티 PR 이 합쳐지기 전. 정기 생성 시각 03:10 (`01:25`)과 시연 시간은 피함 |
| 7 | 단톡 알림 → 각자 `dev` 받기 + 로컬 Docker 다시 만들기 | 전원 | 6번 직후 |
| 8 | 정리 PR: ver18 파일 3개 · 패치 삭제 | B | 6번이 끝난 뒤 |

- **적용 담당이 누구인지는 문서에 없습니다.** ver18 을 공유 DB 에 넣은 기록(`docs/기획/2차_내용.md:224`)에 이름이 없고, 02 도 "DB 관리 담당"이라고만 적었습니다 (`00:49`). 회의에서 이름을 정합니다. 추천: 스크립트를 쓴 사람(B)과 **다른 사람**이 적용. 같은 날 DB 비밀번호를 바꾸는 A 가 자연스럽습니다.
- **DB 먼저, 코드 나중이 안전한 이유**: 서버는 켜질 때 "엔티티의 칸이 DB 에 있는가"만 봅니다 (`application.properties:14`). DB 에 칸 · 테이블이 더 있는 것은 통과합니다. 지금도 `return_at` 은 엔티티에 없지만 테스트 서버가 뜹니다 (1-3 #3). ver19 는 더하기뿐이라 지금 `dev` 코드는 ver19 DB 에서 그대로 켜집니다.
- **반대 순서는 위험합니다.** 새 엔티티(`Report` 등)가 먼저 합쳐지면 공유 DB 에 붙는 모든 서버가 켜지지 않습니다.
- Supabase 화면에서 손으로 칸을 고치지 않습니다 (`docs/협업/git규칙.md:134`).

**2번의 미리 확인 조회** (읽기만. 결과를 PR 에 붙임)

```sql
-- 1) 개수 4종: 27 · 142 · 79 · 14 가 나와야 함
SELECT
  (SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE') AS tables,
  (SELECT count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace
    WHERE n.nspname='public' AND c.contype='c' AND c.conname LIKE 'chk\_%') AS checks,
  (SELECT count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace
    WHERE n.nspname='public' AND c.contype='f') AS fks,
  (SELECT count(*) FROM pg_indexes WHERE schemaname='public' AND indexdef LIKE 'CREATE UNIQUE INDEX%WHERE%') AS partial_unique;

-- 2) 왕복 패치가 들어갔나: 2줄이 나와야 함
SELECT table_name, column_name FROM information_schema.columns
 WHERE table_schema='public' AND column_name IN ('returns_to_origin', 'return_at');

-- 3) 포장 CHECK 가 지금 어떤 모양인가 (4개인지, 누가 고쳤는지)
SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
 WHERE conname IN ('chk_shipment_packaging_type', 'chk_cargo_item_quantity_unit');

-- 4) 지금 들어 있는 포장 값
SELECT 'shipments' AS t, cargo_packaging_type AS v, count(*) FROM shipments GROUP BY 2
UNION ALL
SELECT 'cargo_items', quantity_unit, count(*) FROM shipment_cargo_items GROUP BY 2;

-- 5) return_at 에 값이 있나 (S4 를 고를 때): 0 이어야 함
SELECT count(*) FROM shipments WHERE return_at IS NOT NULL;
```

### 4-2. 먼저 백업할 것

1. **공유 DB 전체 내려받기** (구조 + 데이터). 예: `pg_dump "$DATABASE_URL" --schema=public --no-owner --no-privileges -Fc -f ver18_backup_날짜.dump`. 내려받은 뒤 `pg_restore --list` 로 열리는지 확인합니다.
2. **테이블별 행 수 기록** (적용 뒤 비교용): `users` · `drivers` · `shipments` · `shipment_cargo_items` · `shipment_assignments` · `settlements`.
3. 백업 파일은 **저장소에 올리지 않습니다** (연락처 · 비밀번호 해시가 들어 있음). 접속 값도 문서 · 단톡에 적지 않습니다.

- Supabase 가 자동 백업을 해 주는지는 요금제에 따라 다릅니다 — **확인 필요** (`02:912` 와 같은 항목). 자동 백업을 믿지 말고 1번을 직접 합니다.
- `pg_dump` 는 Supabase 의 직접 연결(또는 세션 방식) 주소로 해야 할 수 있습니다 — **확인 필요**.

### 4-3. 적용 뒤 확인

```sql
-- 1) 개수: 29 · 153 · 87 · 15 (선택 블록에 따라 3-2 표만큼)  → 4-1 의 1번 조회를 다시 실행

-- 2) 포장 CHECK 가 10개 값인가
SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
 WHERE conname IN ('chk_shipment_packaging_type', 'chk_cargo_item_quantity_unit');

-- 3) 새 테이블의 칸 (reports 12칸, user_sanctions 16칸)
SELECT table_name, column_name, data_type, is_nullable, column_default
  FROM information_schema.columns
 WHERE table_schema='public' AND table_name IN ('reports', 'user_sanctions')
 ORDER BY table_name, ordinal_position;

-- 4) 새 UNIQUE 2개
SELECT indexname, indexdef FROM pg_indexes
 WHERE schemaname='public' AND indexname IN ('ux_report_once', 'ux_sanction_active_ban');

-- 5) 기존 데이터가 그대로인가: 4-2 의 2번 행 수와 같아야 함
SELECT 'users' AS t, count(*) FROM users
UNION ALL SELECT 'shipments', count(*) FROM shipments
UNION ALL SELECT 'shipment_assignments', count(*) FROM shipment_assignments
UNION ALL SELECT 'settlements', count(*) FROM settlements;
```

그다음 서버로 확인합니다.

1. 공유 DB 에 붙여 서버를 켬 → 구조 확인을 통과해 켜지는지.
2. 로그인 → 요청 목록 → 요청 1건을 **포장 "묶음"** 으로 등록 → 201 (지금은 400).
3. 왕복 요청 1건을 등록해 지금과 똑같이 되는지 (`01:555` 의 점검표 1번).
4. 빈 Docker DB 를 `화물_ver19.sql` 로 만들고 같은 1~3 (`01:564`).

### 4-4. 되돌리기

| 때 | 방법 |
|---|---|
| 스크립트가 중간에 실패 | 아무것도 안 해도 됩니다. 한 트랜잭션이라 전부 취소됩니다. 오류 문구를 PR 에 붙이고 원인을 봅니다 |
| 적용은 됐는데 새 코드에 문제 | **DB 는 되돌리지 않고 코드만 되돌립니다.** ver19 는 더하기뿐이라 옛 코드가 그대로 돕니다 |
| DB 자체를 ver18 + 패치로 돌려야 할 때 | 아래 스크립트. 신고 · 제재 줄이 생겼거나 새 포장 값을 쓴 요청이 있으면 멈춥니다 |
| 데이터가 망가짐 | 4-2 의 백업으로 복구. 복구 뒤 생긴 데이터는 사라지므로 마지막 수단입니다 |

```sql
-- ver19_to_ver18.sql   ★ 제안 초안 · 적용 금지 ★  (필수 V2~V4 만 되돌림)
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.reports) OR EXISTS (SELECT 1 FROM public.user_sanctions) THEN
    RAISE EXCEPTION '신고 · 제재 데이터가 있습니다. 지우기 전에 백업하고 팀에 알리세요.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.shipments
              WHERE cargo_packaging_type NOT IN ('PALLET', 'BOX', 'UNPACKED', 'OTHER'))
     OR EXISTS (SELECT 1 FROM public.shipment_cargo_items
              WHERE quantity_unit NOT IN ('PALLET', 'BOX', 'UNPACKED', 'OTHER')) THEN
    RAISE EXCEPTION '새 포장 값을 쓴 요청이 있어 CHECK 를 4개로 되돌릴 수 없습니다.';
  END IF;
END $$;

DROP TABLE public.user_sanctions;   -- reports 를 가리키므로 먼저
DROP TABLE public.reports;

ALTER TABLE public.shipments DROP CONSTRAINT chk_shipment_packaging_type;
ALTER TABLE public.shipments ADD CONSTRAINT chk_shipment_packaging_type
    CHECK (cargo_packaging_type IN ('PALLET', 'BOX', 'UNPACKED', 'OTHER'));
ALTER TABLE public.shipment_cargo_items DROP CONSTRAINT chk_cargo_item_quantity_unit;
ALTER TABLE public.shipment_cargo_items ADD CONSTRAINT chk_cargo_item_quantity_unit
    CHECK (quantity_unit IN ('PALLET', 'BOX', 'UNPACKED', 'OTHER'));

COMMIT;
-- 선택 블록을 넣었으면: S1 · S2 · S3 는 DROP COLUMN, S4 는 ADD COLUMN return_at (값은 못 살림)
```

---

## 5. 회의에서 정할 것

| # | 질문 | 선택지 | 추천과 이유 |
|---|---|---|---|
| 1 | **ver19 에 무엇을 넣나** (`00:87` 질문 2) | ① 필수 V1~V4 만 ② 필수 + 3차 안에 쓸 사람이 정해진 선택 칸 ③ 필수 + 선택 전부 | **②.** 00 의 추천("선택 칸도 넣음")을 칸별로 나눠 봤습니다. `return_at` 이 바로 "넣어 두고 안 쓴 칸"의 예라서, 주인이 3차 안에 쓰겠다고 한 칸만 넣습니다. 아래 2 · 4 · 5 · 6 이 칸별 결정입니다 |
| 2 | `distance_source` (S1) | ① 넣음, NULL 허용 ② 넣음, NOT NULL + 기본 `ESTIMATED` ③ 안 넣음 | **①.** 01 은 "없어도 됨"이라 했지만 (`01:236`), 04 D-20 은 "목록 · 상세 · 진행 중이 같은 표기" (`04:724`)를 요구합니다. 등록 뒤에도 출처를 알려면 저장해야 합니다 (이 문서의 해석). NULL 이면 꼬리 글을 안 붙이는 것도 04 와 맞습니다. ②는 직접 입력한 옛 거리까지 "추정"으로 찍힙니다 |
| 3 | 신고 "한 번만"의 기준 (V3) | ① 신고한 사람 + **배차** ② 신고한 사람 + **요청** (01 의 초안 `01:362`) | **①.** 수락한 배차도 출발 전에는 취소되고 요청이 다시 열립니다 (1-3 마). ②면 첫 기사를 신고한 화주가 두 번째 기사를 신고하지 못합니다. 신고의 대표 사유가 "안 옴"이라 실제로 생길 경우입니다 |
| 4 | `return_at` (S4) | ① 뺌 ② 둠 (dbml 에 "안 씀"으로 적음) | **B 가 3차에 쓸 계획이 없으면 ①** (`01:611`). 쓰는 코드가 0건입니다 (1-3 #3). 둘 중 무엇이든 dbml 에는 실제와 같게 적습니다 |
| 5 | 요금 구성 저장 (S2) | ① 안 넣음: 다시 계산할 때 긴급 · 경유 · 왕복을 같이 보냄 ② `text` 1칸 (JSON 글자) ③ 숫자 칸 9개 | **B 가 고름. 저장하기로 하면 ②.** ①은 DB 가 필요 없지만 요금표가 바뀌면 다시 어긋납니다 (`01:491`). ③은 칸이 많고 할증이 늘 때마다 ver 를 올려야 합니다 |
| 6 | 정산 처리자 (S3) | ① 서버 로그만 (DB 없음) ② "마지막 처리자" 1칸 ③ 동작마다 칸 (확정자 · 지급자 …) | **①, D 가 3차 안에 채우겠다고 하면 ②** (`02:830` 의 추천과 같음). ②는 "마지막 한 사람"만 남아 전체 흔적은 여전히 로그입니다 |
| 7 | **[확인 필요 · 법] 탈퇴한 기사의 면허 번호** (H1, `02:836` 질문 16) | ① 탈퇴 때 비움 ② 일정 기간 뒤 비움 ③ 그대로 둠 | **ver19 에는 넣지 않음.** 어느 쪽이 되어도 DB 변경 없이 할 수 있습니다 (2-1). 정해야 할 것은 법입니다: ㉠ 면허 번호가 법이 따로 보호하는 정보인지와 암호화 의무 (`02:894` [L1], 조문 원문 확인 못 함) ㉡ 탈퇴 뒤에도 보관해야 하는 의무 · 기간이 있는지. **확인 전에는 ③ + 02 의 "떠난 기사 연락처 가리기"만** (`02:788`). 다만 "탈퇴한 기사의 면허로 다시 인증이 막히는 문제"(2-1)는 법과 상관없이 A 가 바로 볼 만합니다 |
| 8 | 공유 DB 를 어떻게 ver19 로 만드나 | ① 마이그레이션 (데이터 유지) ② 비우고 `화물_ver19.sql` + 시드로 새로 만듦 | **미리 확인 조회(4-1)가 예상대로면 ①, 다르면 ②.** ②는 파일과 DB 가 확실히 같아지지만 각자 만든 테스트 계정 · 요청이 사라집니다. 시드는 다시 넣어도 된다는 규칙은 있습니다 (`docs/협업/git규칙.md:135`) |
| 9 | 자기 제재 금지 CHECK (S5) | ① 넣음 ② 서버 검사만 | **①.** 한 줄이고, 평가 · 차단과 같은 방식입니다 |

**담당자가 정하고 알림** (회의에서 시간 쓰지 않음)

- 적용 담당 이름과 적용 시각 (4-1).
- 로컬 Docker 의 DB 이름 · 저장 공간 이름을 바꿀지 (3-3 ④) → B.
- 테스트 클래스 이름은 그대로 두기 (3-3 ⑤) → B.
- ver19 시드에 신고 · 경고 · 왕복 예시를 넣을지 (3-3 ③) → 신고 · 경고는 D · A, 왕복은 B.
- 01 초안의 dbml 표기 고치기 (1-3 마의 첫 항목) → 결정이 아니라 고칠 것. B.

---

## 6. 근거 · 출처

### 6-1. 이 문서가 더한 판단 (다른 문서에 없던 것)

| 판단 | 근거 |
|---|---|
| ver19 는 더하기뿐이라 DB 를 먼저 적용해도 됨 | `application.properties:14`, `return_at` 이 엔티티 없이 통과하는 사실 (`TEST/Ver18SchemaTest.java:36-38`) |
| 신고 UNIQUE 를 배차 기준으로 | `BE/assignment/entity/ShipmentAssignment.java:231-237` |
| 영구 정지 UNIQUE 는 dbml 이 아니라 SQL 끝에 | `SQL:5`, `01:402` |
| `distance_source` 는 D-20 때문에 사실상 필요 | `04:724` |
| 면허 번호 비우기는 ver19 없이 가능 | `SQL:60` `:140`, `BE/user/service/WithdrawalService.java:88` |
| 탈퇴한 기사의 면허로 재인증이 막힘 | `BE/verification/service/DriverVerificationServiceImpl.java:140-143`, `BE/user/repository/DriverRepository.java:36-41` |
| 끝 상태 숫자 29 · 153 · 87 · 15 | 3-1 의 표 (손으로 센 것, 실행으로 확인 안 함) |

### 6-2. 확인 못 함 · 확인 필요

**확인 못 함** (DB 접속 · 실행을 하지 않아서)

- 공유 DB 에 왕복 패치가 들어가 있는지, 포장 CHECK 가 지금 4개인지 (1-3 #11) → 4-1 의 조회로 확인.
- 공유 DB 에 손으로 고친 다른 것이 있는지.
- 이 문서의 SQL 이 실제로 도는지. **한 번도 실행하지 않았습니다.**
- 로컬 Docker DB 에서 서버가 정말 멈추는지 (1-3 #8), 포장 "묶음"이 정말 400 인지 (1-3 #7). 코드로 읽은 결과입니다.
- dbml 도구가 새 테이블을 3-1 과 글자까지 같게 뽑는지 → 3-3 ⑤ 의 비교 테스트가 답합니다.
- `./gradlew test` 결과 (이번에 돌리지 않음).

**확인 필요** (바깥 사실)

- 면허 번호의 보호 · 암호화 의무와 탈퇴 뒤 보관 의무 · 기간 (`02:894` [L1], `02:900` `:935`).
- Supabase 요금제의 자동 백업 여부, `pg_dump` 에 쓸 연결 방식 (`02:912`).
- Supabase 는 `public` 의 테이블을 자체 API 로도 내놓을 수 있다고 알고 있습니다. 신고 글 · 제재 사유가 들어갈 새 테이블 2개가 그 길로 열리지 않는지 프로젝트 설정을 봐야 합니다 (기존 27개 테이블도 같은 질문, `02:912`).

### 6-3. 읽은 파일

**끝까지 읽음**

- `db/화물_ver18.sql` (1,197줄), `db/화물_ver18.dbml` (1,224줄), `db/왕복_테스트_마이그레이션.sql` (66줄)
- `Claude outputs/3차_계획서/00_회의요약.md`
- 엔티티 · enum: `PackagingType`, `ShipmentCargoItem`, `Shipment`, `Settlement`, `User`, `Driver`, `VisitRole`, `ShipmentStopExecution`
- `BE/user/repository/DriverRepository.java`, `BE/user/service/WithdrawalService.java`
- `TEST/support/Ver18Database.java`, `TEST/Ver18SchemaTest.java`
- `docker-compose.yml`

**필요한 부분만 읽음**

- `01_추가기능.md`: 1~2번, 3번의 B1 · C1 · Q1 · Q5 와 그 주변, 4~6번 (`:1-142`, `:205-664`)
- `02_보안.md`: SD3 · SD4 · SD5 · SD6 · SD20, 4~7번 (`:401-553`, `:765-944`)
- `03_최적화.md`: 1-A4, OA12, 질문 A3 (`:60-71`, `:178`, `:568`)
- `04_디자인.md`: D-20 (`:198`, `:724`)
- `db/화물_ver18_seed.sql`: 머리말과 처음 60줄, `INSERT` 대상 · 포장 값 검색
- `docs/DB/ver18설명.md` (낱말 검색), `docs/협업/git규칙.md:118-157`, `docs/기획/2차_내용.md:220-226` `:880-886`, `docs/기획/운송시나리오.md:136-150`
- `BE/verification/entity/DriverApplication.java:40-159`, `BE/verification/service/DriverVerificationServiceImpl.java:128-159`, `BE/common/exception/GlobalExceptionHandler.java:88-113`, `BE/assignment/entity/ShipmentAssignment.java:176-239`, `BE/request/service/FeeCalculator.java` (검색), `FE/utils/format.js:86-108`, `TEST/support/Ver18SpringTest.java:20-40`

**한 일 · 안 한 일**

- 한 일: 파일 읽기, 낱말 검색, `git log` (읽기), 일회용 스크립트 2개 (엔티티 ↔ `SQL` 칸 대조, enum ↔ CHECK 값 대조. 파일을 읽기만 하고 저장소 밖 임시 폴더에 둠).
- 안 한 일: SQL 실행, DB 접속, 서버 · 테스트 실행, 코드 · 문서 · 다른 계획서 수정, git 쓰기, 웹 검색.
- 스킬: verification-before-completion (줄 번호 · 숫자 · 파일 1개만 생겼는지 다시 확인).
