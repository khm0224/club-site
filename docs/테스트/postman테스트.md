# Postman 테스트 (인증 A 단계)

`ver2` 브랜치에서 인증 A 단계(로드맵 `VERIFICATION_ROADMAP.md`, 1차 문서 정리 때 삭제 → git 기록에 있음)를 만들면서 Postman으로 확인한 테스트를 정리한 문서예요.
- 단계 번호는 로드맵 단계 번호예요.
- 실제로 돌린 순서는 **0 → 2 → 4 → 6 → 5 → 7 → 8**이에요. 뒤 단계가 앞 단계에서 만든 계정을 쓰니까 이 순서대로 해야 해요.
- 2026-11-04에 모든 단계를 통과했어요(✅).

---

## 0-2차. ver18 DB에서 서버 켜기 (2차부터는 이것만)

2차부터 서버는 **ver18 DB에서만** 켜집니다. `ddl-auto=validate`라서 엔티티와 DB가 다르면 서버가 시작하지 않고, 1차 DB에 붙이면 거기서 멈추므로 1차 DB는 바뀌지 않습니다.

1. **새 DB 준비** (둘 중 하나)
   - **내 컴퓨터 (Docker)**: 프로젝트 맨 위에서 `docker compose up -d` → 처음 켤 때 [`db/화물_ver18.sql`](../../db/화물_ver18.sql) + [`db/화물_ver18_seed.sql`](../../db/화물_ver18_seed.sql)이 자동으로 들어감. 처음부터 다시: `docker compose down -v` 후 다시 `up -d`
   - **새 Supabase 프로젝트**: SQL Editor에 `화물_ver18.sql` 전체를 붙여 넣고 Run → 이어서 `화물_ver18_seed.sql` Run. **1차 DB에는 실행하지 않습니다.**
2. **IDE 실행 설정에 환경변수 4개** (설정 파일에는 쓰지 않음)

| 이름 | Docker일 때 | 설명 |
|---|---|---|
| `SPRING_DATASOURCE_URL` | `jdbc:postgresql://localhost:5432/hwamul_ver18` | 새 DB 주소 |
| `SPRING_DATASOURCE_USERNAME` | `hwamul` | |
| `SPRING_DATASOURCE_PASSWORD` | `hwamul` | |
| `JWT_SECRET` | 32자 이상 아무 무작위 문자열 | **필수** (M3, 기본값 없음 → 없으면 서버가 안 켜짐) |

3. **확인**: 서버가 켜지면 `POST /api/auth/login` `{"email":"hwaju@test.com","password":"password123"}` → `200`
   - 시드 계정 · 요청은 [`db/화물_ver18_seed.sql`](../../db/화물_ver18_seed.sql) 맨 위 설명 (아래 "테스트 계정"과 같은 이메일 · 비밀번호 + `admin@test.com`, 1차 0~8단계를 모두 마친 상태)
4. **Docker도 DB도 없이 확인만**: `backend` 폴더에서 `./gradlew test` → 테스트용 내장 PostgreSQL에 ver18 + 시드를 넣고 `validate`로 서버를 띄워 로그인 · 조회 API까지 확인 (`BackendApplicationTests`, `Ver18SchemaTest`)

### 0-2차-쿠키. 로그인 토큰이 쿠키로 바뀜 (P1-8 C3, 2026-11-10부터)

로그인 응답 **본문에 토큰이 없습니다.** 토큰은 `Set-Cookie: access_token=…; HttpOnly`로 오고, Postman이 자동으로 저장해서 다음 요청에 붙입니다.

| 하고 싶은 것 | 방법 |
|---|---|
| 조회(`GET`) | 로그인만 하면 됨. Authorization 탭은 **No Auth** 그대로 |
| 값을 바꾸는 요청(`POST` · `PATCH` · `PUT` · `DELETE`) | 아래 둘 중 하나 |
| ① 쿠키 방식 (화면과 같음) | 주소 아래 **Cookies** → `localhost` → `XSRF-TOKEN` 값을 복사해서 Headers에 `X-XSRF-TOKEN: <그 값>` 추가. 없으면 `403` `요청을 확인하지 못했습니다. …` |
| ② 헤더 방식 (예전처럼) | Cookies → `access_token` 값(`eyJ...`)을 복사해서 Authorization 탭 → Bearer Token. **헤더가 있으면 `X-XSRF-TOKEN` 없이 됨** |
| 다른 계정으로 바꾸기 | 그 계정으로 다시 로그인 (쿠키가 덮어써짐). Bearer Token을 직접 넣었다면 그 값이 쿠키보다 우선하므로 같이 바꾸기 |
| 로그아웃 상태로 만들기 | Cookies에서 `access_token` 삭제 (또는 `POST /api/users/me/logout`) |

- `/api/auth/**`(로그인 · 가입 · 비밀번호 재설정)는 쿠키가 남아 있어도 `X-XSRF-TOKEN` 없이 됩니다.
- ①을 매번 복사하기 번거로우면 컬렉션 **Scripts → Pre-request**에 한 번만:
  ```js
  const jar = pm.cookies.jar()
  jar.get('http://localhost:8080', 'XSRF-TOKEN', (err, value) => {
    if (value) pm.request.headers.upsert({ key: 'X-XSRF-TOKEN', value })
  })
  ```
  (처음 한 번 Postman이 쿠키 접근 허용을 물으면 `localhost`를 허용)

> 아래 0번 이후는 **1차(ver08) 때 기록**입니다. 2차 API가 바뀌면 각 파트가 자기 이름으로 새 단계를 추가합니다 (2차_내용 9번). 1차 기록의 "토큰: Bearer Token"은 위 ② 방식으로 읽으면 됩니다.

---

## 0. 시작 전에 꼭 할 것 (1차 기록)

1. **DB에 적용 SQL 실행**
   - Supabase SQL Editor에 `db/ver08_A단계_적용.sql`(2차 정리 때 삭제 → git 기록에 있음)을 통째로 붙여 넣고 Run 해요. DB마다 한 번이면 돼요.
   - `화물_ver08.sql`(전체 설계 파일)은 실행하면 **안 돼요.** 붙여 넣었을 때 "creates tables" / RLS 경고가 뜨면 잘못된 파일이니 Cancel 하세요.
   - "destructive operation" 경고는 정상이에요(`DROP COLUMN driver_type` 때문). 그대로 진행하면 돼요.
2. **서버 켜기**: Eclipse 콘솔에 `Started BackendApplication`이 나오면 시작해요. 코드를 바꿨으면 다시 켜요.
3. **Postman 공통 규칙**

| 항목 | 설정 |
|---|---|
| 주소 | 모두 `http://localhost:8080` 뒤에 붙여요 |
| Body | **raw → JSON** (form-data 안 됨) |
| 토큰 | **Authorization 탭 → Type: Bearer Token → Token 칸에 `eyJ...`만** |
| 탭 | 요청마다 **새 탭(`+`)**. 예전 탭을 고쳐 쓰면 Headers·Params가 남아서 꼬여요 |

> **토큰 넣는 곳 헷갈리지 않기**
> - Authorization 탭의 Token 칸 → `eyJ...`만 (`Bearer` 빼기, Postman이 자동으로 붙여요)
> - Headers 탭에 직접 `Authorization` 줄을 쓸 때 → `Bearer eyJ...` (`Bearer` + 띄어쓰기 한 칸 넣기)

---

## 테스트 계정

비밀번호는 모두 `password123`이에요.

| 이메일 | 이름 | 휴대폰 | 역할 | 쓰는 단계 |
|---|---|---|---|---|
| `choi@test.com` | 최직영 | 010-1111-1111 | 기사 (직영) | 0, 4, 5-A, 7, 8 |
| `kim@test.com` | 김지입 | 010-2222-2222 | 기사 (지입) | 5-B, 7 |
| `new@test.com` | 신입 | — | 기사 (인증 안 함) | 8 |
| `wrong@test.com` | 엉뚱이 | — | 회사 화주 (남의 번호로 잘못 가입) | 6 |
| `hwaju@test.com` | 이화주 | 010-4444-4444 | 회사 화주 (진짜 회사) | 6, 8 |
| `park@test.com` | 박화주 | 010-6666-6666 | 개인 화주 (본인인증 안 함) | 0, 8 |

가상 기관 데이터(`backend/src/main/resources/mock/registry.json`)의 사업자번호:

| 번호 | 이름 | 용도 |
|---|---|---|
| `2208162517` | 한빛운수 | 운송사 (최직영·김지입 소속) |
| `1234567891` | 김지입운송 | 김지입 본인 사업자 |
| `4567890121` | 이화주물산 | 회사 화주 (6단계) |
| `3456789013` | 박개인화물 | (아직 테스트 안 함) |
| `5678901230` | 정혼합운송 | (아직 테스트 안 함) |
| `1018600006` | 폐업상사 | 폐업 상태 (아직 테스트 안 함) |

---

## 0단계: 가입 · 로그인 · 내 정보 ✅

| # | 요청 | Body | 기대 결과 |
|---|---|---|---|
| 1 | `POST /api/auth/signup/driver` | `{"email":"choi@test.com","password":"password123","name":"최직영","phone":"010-1111-1111","licenseNumber":"11-22-222222-02","driverType":"DIRECT"}` | `201` 회원가입이 완료되었습니다. (`driverType`은 없어진 칸이라 무시돼요) |
| 2 | `POST /api/auth/signup/personal` | `{"email":"park@test.com","password":"password123","name":"박화주","phone":"010-6666-6666"}` | `201` |
| 3 | `POST /api/auth/login` | `{"email":"choi@test.com","password":"password123"}` | `200`, 응답의 `token` 복사 |
| 4 | `GET /api/users/me` (토큰: 최직영, Body none) | — | `200`, `driver.verificationStatus: "NOT_APPROVED"`, `driverType` 없음 |

**처음 돌렸을 때와 달라진 것**
- 처음에는 `lee@test.com`으로 `456-78-90123` 회사 가입(201)을 하고, 같은 번호를 하이픈 없이 다시 가입해서 409가 나오는지 봤어요.
- 2단계부터는 사업자번호 검증번호를 검사해서, 이 번호는 이제 `400` "사업자등록번호가 올바르지 않습니다. 번호를 다시 확인해 주세요."가 나와요.
- 하이픈이 있든 없든 같은 번호로 보는지는 6단계 1·2번에서 확인돼요.

---

## 2단계: 검증기 단위 테스트 (Postman 아님) ✅

API가 없는 단계라 JUnit으로 확인해요. DB 없이 돌아가요.
- **Eclipse**: `backend/src/test/java` → `com.bootcamp.backend.verification` 패키지 우클릭 → Run As → JUnit Test → `Runs: 25/25` 초록 막대
- **터미널**: `cd backend` → `./gradlew test --tests "com.bootcamp.backend.verification.*"`

⚠ `src/test/java` 전체나 `BackendApplicationTests`는 돌리지 마세요. 서버 전체가 떠서 실제 DB에 접속해요.

---

## 4단계: 휴대폰 본인인증 ✅

토큰: **최직영**

| # | 요청 | Body | 기대 결과 |
|---|---|---|---|
| 1 | `POST /api/verifications/phone/request` | `{"phone":"010-1111-1111"}` | `200`, `demoCode` 6자리 |
| 2 | `POST /api/verifications/phone/confirm` | `{"phone":"010-1111-1111","code":"000000"}` | `400` 인증번호가 올바르지 않습니다. |
| 3 | `POST /api/verifications/phone/confirm` | `{"phone":"010-1111-1111","code":"1번에서 받은 숫자"}` | `200` `{"phoneVerified":true,"verifiedName":"최직영"}` |
| 4 | `GET /api/users/me` | none | `"phoneVerified": true` |

- 인증번호는 **3분** 안에 확인해야 해요. 늦으면 1번을 다시 보내서 새 번호를 받아요.
- 서버를 다시 켜면 발급한 번호가 사라져요(메모리에 저장해서).

**실패 케이스 (선택)**

| 요청 | 기대 결과 |
|---|---|
| 1번을 `{"phone":"010-9999-9999"}`로 | `404` 등록되지 않은 휴대폰 번호입니다. |
| 1번 없이 바로 3번 | `400` 인증번호를 먼저 요청해 주세요. |
| 다른 사람 토큰으로 1번 `{"phone":"010-1111-1111"}` | `400` 가입한 이름과 휴대폰 명의자가 다릅니다. (2026-11-13부터 **인증번호를 보내기 전에** 막힘, 60초 대기 · 횟수에 안 들어감) |
| 토큰 없이 1번 | `401` 로그인이 필요합니다. |

---

## 6단계: 회사 화주 가입 변경 + 회사 인증 ✅

이런 상황을 테스트해요: 누가 남의 사업자번호로 먼저 가입해 뒀는데, 진짜 회사가 가입하고 인증해서 그 회사를 가져가요.

| # | 토큰 | 요청 | Body | 기대 결과 |
|---|---|---|---|---|
| 1 | 없음 | `POST /api/auth/signup/company` | `{"email":"wrong@test.com","password":"password123","name":"엉뚱이","companyName":"엉뚱상사","businessNumber":"456-78-90121"}` | `201` (남의 번호로 가입) |
| 2 | 없음 | `POST /api/auth/signup/company` | `{"email":"hwaju@test.com","password":"password123","name":"이화주","phone":"010-4444-4444","companyName":"이화주물산","businessNumber":"4567890121","representativeName":"이화주"}` | **`201`** (409 아님. 인증 전 회사라서 그 회사에 붙어요. 하이픈 없는 번호도 같은 번호로 인식) |
| 3 | 없음 | `POST /api/auth/login` | `{"email":"hwaju@test.com","password":"password123"}` | 이 토큰으로 4~8번 |
| 4 | 이화주 | `POST /api/verifications/phone/request` | `{"phone":"010-4444-4444"}` | `demoCode` |
| 5 | 이화주 | `POST /api/verifications/phone/confirm` | `{"phone":"010-4444-4444","code":"받은 숫자"}` | `phoneVerified: true` |
| 6 | 이화주 | `POST /api/verifications/company` | `{"openDate":"2020-03-16","representativeName":"이화주"}` | `200` `status: "REJECTED"`, 개업일자가 일치하지 않습니다. |
| 7 | 이화주 | `POST /api/verifications/company` | `{"openDate":"2020-03-15","representativeName":"이화주"}` | `200` **`status: "APPROVED"`** |
| 8 | 이화주 | `GET /api/users/me` | none | `companyName: "이화주물산"` (엉뚱상사 → 진짜 이름), `phone`·`address`는 `null` |
| 9 | 없음 | `POST /api/auth/login` | `{"email":"wrong@test.com","password":"password123"}` | 엉뚱이 토큰 |
| 10 | 엉뚱이 | `GET /api/users/me` | none | **`"company": null`** (회사에서 내보내짐) |
| 11 | 없음 | `POST /api/auth/signup/company` | `{"email":"third@test.com","password":"password123","name":"삼번","companyName":"x","businessNumber":"4567890121"}` | `409` 이미 등록된 사업자등록번호입니다. (이제 인증된 회사) |

**추가 확인 (선택)**

| 요청 | 기대 결과 |
|---|---|
| 이화주 토큰으로 7번 한 번 더 | `409` 이미 인증이 완료되었습니다. |
| 기사 토큰으로 7번 | `403` 권한이 없습니다. |
| 박화주(개인) 토큰으로 7번 | `400` 개인 화주는 사업자 인증이 필요 없습니다. |

---

## 5단계: 기사 인증 신청 ✅

### A. 최직영 (직영): 거절 → 재신청 → 승인
토큰: **최직영** (4단계에서 본인인증 완료)

| # | 요청 | Body | 기대 결과 |
|---|---|---|---|
| A1 | `GET /api/verifications/me` | none | `verificationStatus: "NOT_SUBMITTED"`, `workTypes` 4개 |
| A2 | `POST /api/verifications/driver` | `{"requestedType":"INDIVIDUAL","affiliationType":"DIRECT","licenseNumber":"11-22-222222-02","licenseExpiryDate":"2030-03-01","freightCertificateNumber":"2023-005678"}` | `400` 개인 방식은 소속 관계를 선택하지 않습니다. |
| A3 | `POST /api/verifications/driver` | `{"requestedType":"COMPANY","affiliationType":"DIRECT","licenseNumber":"11-22-222222-02","licenseExpiryDate":"2031-01-01","freightCertificateNumber":"2023-005678","carrierBusinessNumber":"2208162517"}` | `200` **`REJECTED`**, 면허 유효기간이 등록 정보와 다릅니다. (만료일을 일부러 틀리게) |
| A4 | `GET /api/verifications/me` | none | `REJECTED`, `rejectionReason` 있음, `prefill`에 A3 값 |
| A5 | `POST /api/verifications/driver` | A3과 같고 `"licenseExpiryDate":"2030-03-01"`만 바꿈 | `200` **`APPROVED`**, `checks` 4개 모두 `passed: true` |
| A6 | A5 한 번 더 | — | `409` 이미 인증이 완료되었습니다. |
| A7 | `GET /api/verifications/me` | none | `APPROVED`, `approved: {"workType":"DIRECT","carrierName":"한빛운수","businessName":null}` |

### B. 김지입 (지입): 방식을 잘못 고름 → 지입으로 재신청

| # | 토큰 | 요청 | Body | 기대 결과 |
|---|---|---|---|---|
| B1 | 없음 | `POST /api/auth/signup/driver` | `{"email":"kim@test.com","password":"password123","name":"김지입","phone":"010-2222-2222","licenseNumber":"11-24-123456-01"}` | `201` |
| B2 | 없음 | `POST /api/auth/login` | `{"email":"kim@test.com","password":"password123"}` | 이 토큰으로 B3~B6 |
| B3 | 김지입 | `phone/request` → `phone/confirm` | `{"phone":"010-2222-2222"}` → `{"phone":"010-2222-2222","code":"받은 숫자"}` | `phoneVerified: true` |
| B4 | 김지입 | `POST /api/verifications/driver` | `{"requestedType":"HYBRID","affiliationType":"DIRECT","licenseNumber":"11-24-123456-01","licenseExpiryDate":"2029-05-01","freightCertificateNumber":"2024-001234","businessNumber":"1234567891","carrierBusinessNumber":"2208162517"}` | `REJECTED`, 한빛운수의 직영 기사 명단에 없습니다. ("혼합"을 잘못 고른 경우) |
| B5 | 김지입 | B4에서 `"affiliationType":"JIIP"`만 바꿈 | — | **`APPROVED`**, 5개 항목 모두 통과 (소속 운송사: "한빛운수 위·수탁 차주") |
| B6 | 김지입 | `GET /api/verifications/me` | none | `approved: {"workType":"JIIP","carrierName":"한빛운수","businessName":"김지입운송"}` |

> `requestedType` + `affiliationType` 조합 = 일하는 방식
> `COMPANY`+`DIRECT` = 직영 / `HYBRID`+`JIIP` = 지입 / `INDIVIDUAL`+없음 = 개인 / `HYBRID`+`DIRECT` = 혼합

---

## 7단계: 차량 등록 ✅

모두 `POST /api/vehicles`예요.

### 최직영 토큰 (직영, 한빛운수)

| # | Body | 기대 결과 |
|---|---|---|
| 1 | `{"plateNumber":"경기12바3456","vehicleType":"CARGO","tonnage":5.0}` | **`201`**, `ownerType: "COMPANY"`, `ownerCompanyName: "한빛운수"`, `APPROVED` |
| 2 | `{"plateNumber":"경기34사5678","vehicleType":"WING","tonnage":5.0}` | `400` 이 차량의 수탁 차주가 본인이 아닙니다. (김지입 지입 차) |
| 3 | `{"plateNumber":"서울56아7890","vehicleType":"REFRIGERATED","tonnage":1.0}` | `400` 차량 명의자가 본인이 아닙니다. (박개인 명의) |
| 4 | `{"plateNumber":"12가3456","vehicleType":"CARGO","tonnage":1.0}` | `400` 자가용 차량은 등록할 수 없습니다. |
| 5 | `{"plateNumber":"경기56바7890","vehicleType":"CARGO","tonnage":3.0}` | `400` 차종 또는 톤수가 등록 정보와 다릅니다. (실제 2.5톤) |

### 김지입 토큰 (지입, 한빛운수)

| # | Body | 기대 결과 |
|---|---|---|
| 6 | `{"plateNumber":"경기12바3456","vehicleType":"CARGO","tonnage":5.0}` | `409` 이미 등록된 차량 번호입니다. |
| 7 | `{"plateNumber":"경기56바7890","vehicleType":"CARGO","tonnage":2.5}` | `400` 지입 기사는 본인이 수탁 차주인 차량만 등록할 수 있습니다. |
| 8 | `{"plateNumber":"경기34사5678","vehicleType":"WING","tonnage":5.0}` | **`201`**, `COMPANY`, `한빛운수`, `APPROVED` |
| 9 | `GET /api/vehicles/me` (Body none) | 8번 차 1대가 `APPROVED`로 보임 |

(선택) 인증 안 한 기사로 1번 Body를 보내면 `403` 기사 인증을 완료해야 차량을 등록할 수 있습니다.

### 리프트 · 적재함 크기 (P3-7, 2026-11-10)

등록 Body에 `"hasLift":true,"cargoLengthCm":420,"cargoWidthCm":210,"cargoHeightCm":200`을 더 붙일 수 있어요 (모두 선택, 안 보내면 리프트 없음 · 크기 없음). 응답과 `GET /api/vehicles/me`에도 같은 4칸이 내려와요. 고칠 때는 `PATCH /api/vehicles/{vehicleId}/details` (최직영 토큰, 쿠키 로그인이면 `X-XSRF-TOKEN` 헤더도). **보낸 값으로 통째로 바꿔요** — 빼면 삭제.

| # | Body | 기대 결과 |
|---|---|---|
| 10 | `{"hasLift":true,"cargoLengthCm":420.5,"cargoWidthCm":210,"cargoHeightCm":200}` | `200`, 네 칸이 바뀐 차 |
| 11 | `{"hasLift":false,"cargoLengthCm":400}` | `200`, 리프트 `false`, 길이만 400, 폭 · 높이 `null` |
| 12 | `{}` | `200`, 시드 상태로 (리프트 없음 · 크기 `null`) |
| 13 | `{"cargoHeightCm":401}` | `400` 적재함 높이는 400cm 이하여야 합니다. (길이 1~2000, 폭 1~300, 높이 1~400) |
| 14 | 김지입 토큰으로 최직영의 `vehicleId` | `403` 내 차량만 수정할 수 있습니다. |

차종 · 톤수 · 번호는 기관 확인을 거친 값이라 이 API로 못 바꿔요.

### 소속 기사 승인 · 거절 (P3-8, 2026-11-10)

운송사(회사) ADMIN이 쓰는 API예요. 시드의 `hwaju@test.com`(이화주물산, 인증 완료, ADMIN)으로 로그인해요. 기사 인증이 승인되면 소속이 바로 `ACTIVE`가 되므로 앱 안에서는 `PENDING`이 안 생겨요 → **먼저 Supabase SQL Editor에서 신청 한 건을 만들어요.** 시드 기사(choi · kim)는 쓰지 말고, 새로 가입한 기사 이메일을 넣어요.

```sql
WITH m AS (
  INSERT INTO company_members (user_id, company_id, affiliation_type, status, requested_at)
  SELECT u.user_id, c.company_id, 'DIRECT', 'PENDING', now()
  FROM users u, companies c
  WHERE u.email = '새기사@test.com' AND c.business_number = '4567890121'
  RETURNING company_member_id)
INSERT INTO company_member_roles (company_member_id, role)
SELECT company_member_id, 'DRIVER' FROM m;
```

| # | 요청 (hwaju 토큰) | 기대 결과 |
|---|---|---|
| 15 | `GET /api/companies/me/members` | `200`, 방금 넣은 기사가 `PENDING`으로 (`?status=ACTIVE` · `REJECTED` · `LEFT`도 가능, 잘못된 값은 `400`) |
| 16 | `POST /api/companies/me/members/{companyMemberId}/approve` (Body none) | `200`, `ACTIVE`. DB에 `approved_at` · `joined_at` · `approved_by_user_id`(hwaju) |
| 17 | 16번을 한 번 더 | `409` 이미 처리된 신청입니다. |
| 18 | `POST .../{id}/reject` Body `{"reason":""}` | `400` 거절 사유를 입력해 주세요. |
| 19 | `POST .../{id}/reject` Body `{"reason":"소속 확인이 안 됩니다"}` (다른 `PENDING` 건) | `200`, `REJECTED` + 사유 |
| 20 | 기사 토큰(최직영 등)으로 `GET /api/companies/me/members` | `403` 권한이 없습니다. |
| 21 | 인증 전 회사 화주 토큰으로 같은 요청 | `403` 회사 인증이 끝난 뒤에 이용할 수 있습니다. |
| 22 | 다른 회사 ADMIN 토큰으로 이 회사의 `{id}` approve | `404` 소속 신청을 찾을 수 없습니다. |

쿠키 로그인이면 POST에는 `X-XSRF-TOKEN` 헤더도 필요해요. 화면은 hwaju로 로그인 → 사이드바 **소속 기사**(`/company/members`).

### 정기 배송 규칙 (P5-1, 2026-11-10)

hwaju 토큰으로 해요 (POST · PATCH는 `X-XSRF-TOKEN` 또는 Bearer). 원본 요청 번호는 `GET /api/requests`로 본 `shipmentId`예요.

| # | 요청 | 기대 결과 |
|---|---|---|
| 23 | `POST /api/recurring` `{"templateShipmentId":<번호>,"repeatDays":["fri","TUE"],"pickupTime":"09:00","startDate":"<내일>","endDate":"<두 달 뒤>","excludedCargoConfirmed":true}` | **`201`**, `repeatDays: ["TUE","FRI"]`, `repeatDaysLabel: "화 · 금"`, `ACTIVE`, `vehicleCount: 1` |
| 24 | 같은 Body에서 `"excludedCargoConfirmed":false` | `400` 위험물 · 정밀 장비 · 해외 운송 화물이 아닌지 확인해 주세요. |
| 25 | `"repeatDays":[]` / `["FUNDAY"]` | `400` 반복 요일을 한 개 이상… / 요일 값이 올바르지 않습니다. |
| 26 | `startDate`가 어제 / `endDate`가 시작일보다 앞 / 기간 367일 초과 / `vehicleCount` 0 · 11 | `400` (각각 서버 문구) |
| 27 | `GET /api/recurring` | 내 규칙 목록 |
| 28 | `PATCH /api/recurring/{id}` `{"repeatDays":["MON","SAT"],"pickupTime":"10:00","startDate":"<처음과 같게>","endDate":"…","vehicleCount":3}` | `200`, 통째로 바뀜 (`preferredDriverId`를 빼면 `null`) |
| 29 | `POST /api/recurring/{id}/pause` → `/resume` → `/end` (Body none) | 각각 `200` (`PAUSED` → `ACTIVE` → `ENDED`). 같은 요청을 한 번 더 / 종료 뒤 resume · pause · PATCH는 `409` |
| 30 | 다른 화주 토큰으로 이 규칙 pause · 이 요청으로 만들기 | `403` / 기사 토큰은 `403`, 토큰 없음 `401`, 없는 번호 `404` |

화면은 hwaju로 로그인 → 요청 상세의 **[정기 배송으로 설정]** → 저장하면 `/company/recurring`.

### 정기 배송 자동 생성 (P5-2, 2026-11-10)

요청은 **규칙을 만들거나 고치거나 다시 시작한 직후 오늘~3일 뒤 날짜가 바로 만들어지고**, 그 뒤는 새벽 3시 10분(한국 시간)에 서버가 알아서 만들어요. 그래서 이 관리자 API는 시연이나 빠진 날 채우기용 보조예요. 직접 돌려 보려면 **관리자(`admin@test.com`, 비밀번호 `password123`)로 로그인**해서 직접 돌려요 (화주 · 기사는 `403`).

| # | 요청 (admin 토큰) | 기대 결과 |
|---|---|---|
| 31 | `POST /api/admin/recurring/generate?date=<YYYY-MM-DD>` (Body none) | `200` `{"created":N,"skipped":M,"failed":0}` — 그 날짜의 회차를 만듦 |
| 32 | `POST /api/admin/recurring/generate` (날짜 없이) | 오늘 · 내일 · 모레 · 3일 뒤를 모두 확인. 이미 만든 날은 건너뜀 (`skipped`) |
| 33 | 31번을 한 번 더 | `created: 0` — 중복으로 안 만들어짐 |

확인 순서: ① hwaju로 규칙을 만들어요 (요일은 **내일이나 모레가 되는 요일**, 시작일 = 내일). ② admin으로 로그인해 32번. ③ hwaju로 다시 로그인해 `GET /api/requests`(또는 화면 **전체 요청**)에 상차일이 그 날짜인 새 요청이 생겼는지 봐요. 대수를 3으로 했으면 3건이 같은 `group_id`로 만들어져요. 날짜가 요일에 안 맞거나 상차까지 1시간이 안 남으면 안 만들어져요.
- 이 Postman 요청은 **쿠키 로그인이면 `X-XSRF-TOKEN` 헤더가 필요**해요 (또는 Bearer). admin으로 로그인하면 쿠키가 admin 것으로 바뀌니 화면은 다시 로그인하세요.

### 정기 배송 날짜 예외 (P5-3, 2026-11-11)

hwaju 토큰으로 해요 (POST · DELETE는 `X-XSRF-TOKEN` 또는 Bearer). `{id}` = 규칙의 `recurringId`, 날짜 칸은 모두 `YYYY-MM-DD`예요.

| # | 요청 | 기대 결과 |
|---|---|---|
| 34 | `POST /api/recurring/{id}/exceptions` `{"serviceDate":"<반복 요일인 날>","exceptionType":"SKIP","reason":"설 연휴"}` | **`201`**, `exceptionType: SKIP`, `applied: false`. 그날은 새벽 생성에서 빠짐 |
| 35 | 같은 날짜로 한 번 더 | `409` 그 날짜에는 이미 예외가 있습니다. |
| 36 | `{"serviceDate":"<반복 요일이 아닌 날>","exceptionType":"EXTRA","pickupTime":"14:00","vehicleCount":2}` | `201` (그날 14:00 · 2대로 생성) |
| 37 | `{"serviceDate":"<반복 요일>","exceptionType":"OVERRIDE","pickupTime":"07:30"}` | `201` (대수는 규칙 값). `pickupTime` · `vehicleCount` 둘 다 없으면 `400` |
| 38 | `SKIP`에 `pickupTime` 넣기 / 반복 요일이 아닌 날 `SKIP` · `OVERRIDE` / 반복 요일인 날 `EXTRA` / 어제 날짜 | 각각 `400` (서버 문구) |
| 39 | **이미 요청이 만들어진 날**(생성 실행 뒤)에 `SKIP` | `201`, `applied: true`. 그날 요청이 모두 취소됨 (`GET /api/requests` 에서 취소 내역). 한 건이라도 배차가 시작됐으면 `409` |
| 40 | 이미 만들어진 날에 `OVERRIDE` · `EXTRA` | `409` 이미 요청이 만들어진 날입니다. |
| 41 | `GET /api/recurring/{id}/exceptions` / `DELETE /api/recurring/{id}/exceptions/{exceptionId}` | 목록 / 아직 반영 안 된 예외는 `200`, 반영된 것(`applied: true`)은 `409` |
| 42 | 종료한 규칙에 등록 · 삭제 / 남의 규칙 / 기사 토큰 | `409` / `403` / `403` (일시 중지 규칙은 등록 가능) |

화면은 hwaju로 로그인 → **정기 배송** → 규칙 카드의 **날짜 예외**를 펼쳐요.

### 정기 운송 우선 기사 제안 (P5-4, 2026-11-11)

규칙에 **우선 기사**가 있으면, 자동 생성이 만든 **첫 번째 요청**을 그 기사에게 먼저 제안해요 (기한: 24시간, 단 상차 1시간 전까지). 시드 `choi@test.com`(5톤 카고 차량)을 우선 기사로 쓰면 편해요. 우선 기사는 규칙을 만들 때 **"이번 기사에게 우선 배정"** 체크(요청에 배차된 기사가 있을 때)나 `POST /api/recurring`의 `preferredDriverId`로 정해요.

| # | 요청 | 기대 결과 |
|---|---|---|
| 43 | admin으로 `POST /api/admin/recurring/generate?date=<날짜>` (P5-2와 같음) | `created: 1` 이상 |
| 44 | choi 토큰으로 `GET /api/offers/me` | 방금 만든 요청이 제안으로 보임 (`offerId`, `expiresAt`) |
| 45 | **다른 기사**(kim 등) 토큰으로 `GET /api/requests/open?size=50` | 그 요청이 **없음** (제안 중이라 가려짐). 같은 회차의 나머지 순번은 보임 |
| 46 | kim 토큰으로 `POST /api/requests/{shipmentId}/applications` (Body 없음) | `409` 정기 운송 우선 기사에게 먼저 제안 중인 요청입니다. 기한이 지나면 공개됩니다. |
| 47 | choi 토큰으로 `POST /api/offers/{offerId}/accept` (Body none) | **`200`**, `shipmentAssignmentId`. 요청이 `ASSIGNED`, 제안이 `ACCEPTED`. (알림 `RECURRING_OFFER`는 제안이 만들어질 때 choi에게 이미 가 있음 — 알림함 화면은 P6) |
| 48 | (다른 제안으로) choi 토큰 `POST /api/offers/{offerId}/reject` | `200`, 요청이 일반 공개 목록에 나타남 (45번 목록에 보임) |
| 49 | 47 · 48을 한 번 더 / 남의 제안 번호 | `409` 이미 처리된 제안입니다. / `403` |
| 50 | 화주 토큰으로 `GET /api/offers/me` | `403`, 토큰 없음 `401` |

기한이 지난 제안은 5분마다 `EXPIRED`로 닫히고, 닫히기 전에도 이미 공개 목록에 나타나요. 화면은 choi로 로그인 → 사이드바 **정기 제안**(`/driver/offers`)에서 [수락하기] · [거절].

---

## 8단계: 승인 전 기능 잠금 ✅

계정 하나씩 차례로 해요. 토큰은 각 단계를 시작할 때 한 번만 바꿔요.

**운송 요청 Body** (공통)
```json
{"pickupAddress":"서울 강남구","deliveryAddress":"경기 수원시","cargoType":"일반","requiredVehicleType":"CARGO","requiredTonnage":1.0,"distanceKm":30,"pickupAt":"2026-11-10T09:00:00"}
```

| 순서 | 토큰 | 요청 | 기대 결과 |
|---|---|---|---|
| 1 | 이화주 (`hwaju@test.com`, 회사 인증 완료) | `POST /api/requests` + 위 Body | **`201`**, 응답의 요청 번호를 **[번호]**로 적어 두기 |
| 2 | 박화주 (`park@test.com`, 본인인증 안 함) | `POST /api/requests` + 위 Body | `403` 인증을 완료해야 운송 요청을 등록할 수 있습니다. |
| 3 | 신입 (가입: `{"email":"new@test.com","password":"password123","name":"신입","licenseNumber":"11-99-999999-99"}` → 로그인) | `POST /api/requests/[번호]/accept` (Body none) | `403` 기사 인증을 완료해야 요청을 수락할 수 있습니다. |
| 4 | 최직영 (`choi@test.com`) | `POST /api/requests/[번호]/accept` (Body none) | **수락 성공** |

**추가 확인 (선택, 아직 안 해봄)**

| 토큰 | 요청 | 기대 결과 |
|---|---|---|
| 신입 | `GET /api/requests/open/[번호]` | `eligibility.verified: false`, `canAccept: false` |
| 최직영 (수락 전) | `GET /api/requests/open/[번호]` | `verified: true`, `hasSuitableVehicle: true`, `suitablePlateNumber: "경기12바3456"`, `canAccept: true` |
| 최직영 | `GET /api/users/me` | 최상위에 `"verificationStatus": "APPROVED"` |

---

## Supabase에서 결과 확인 (선택)

```sql
-- 회사: 한빛운수·김지입운송은 CARRIER APPROVED, 이화주물산은 APPROVED
SELECT business_number, company_name, company_type, verification_status FROM companies;

-- 소속: 최직영 DRIVER DIRECT ACTIVE, 김지입 DRIVER JIIP ACTIVE, 엉뚱이 LEFT
SELECT u.name, m.member_role, m.affiliation_type, m.status
  FROM company_members m JOIN users u USING (user_id);

-- 기사 신청서: 거절 행 → 승인 행 순서로 남아 있음
SELECT driver_id, requested_type, requested_affiliation_type, status, rejection_reason
  FROM driver_applications ORDER BY 1;

-- 차량: 두 대 모두 COMPANY 명의 (owner_company_id 있음, owner_user_id 비어 있음)
SELECT plate_number, owner_type, owner_user_id, owner_company_id, verification_status FROM vehicles;

-- 배정: 경기12바3456 → 최직영, 경기34사5678 → 김지입, ended_at 비어 있음
SELECT v.plate_number, u.name, a.company_member_id, a.ended_at
  FROM vehicle_assignments a JOIN vehicles v USING (vehicle_id)
  JOIN drivers d USING (driver_id) JOIN users u ON u.user_id = d.user_id;
```

---

## 자주 난 실수와 응답

| 응답 | 원인 | 해결 |
|---|---|---|
| `415` JSON 형식(Content-Type: application/json)으로 보내 주세요. | Body를 form-data로 보냄 | Body → **raw → JSON** |
| `405` 요청 방식이 올바르지 않습니다. | GET/POST를 잘못 고름 (예: 로그인을 GET으로, `users/me`를 POST로) | 로그인·인증 요청은 **POST**, `users/me`·`verifications/me`는 **GET** (4단계 전에는 이 경우가 500이나 401로 보였어요) |
| `401` 로그인이 필요합니다. | Authorization 헤더가 아예 없거나 `Bearer `로 시작하지 않음 | Authorization 탭 → Bearer Token에 `eyJ...` / Headers에 직접 쓰면 `Bearer eyJ...` |
| `401` (토큰을 넣었는데도) | Token 칸에 `Bearer eyJ...`를 넣어서 `Bearer Bearer`가 됨 | Token 칸에는 `eyJ...`만 |
| `400` 요청 형식이 올바르지 않습니다. | Body가 비어 있음 | Body → raw → JSON에 내용 넣기 |
| `403` 권한이 없습니다. | 다른 역할 토큰 (예: 회사 토큰으로 기사 인증) | 그 단계 계정으로 다시 로그인해서 토큰 교체 |
| 기대와 다른 사유 (예: 최직영 테스트에 "지입 기사는…") | 앞 단계의 다른 기사 토큰이 남아 있음 | 토큰 교체 |
| `409` 이미 가입된 이메일입니다. | Send를 두 번 누름 | 첫 번째가 성공한 거라 정상. 다음 단계로 |
| `500` + 콘솔에 `null value in column "driver_type"` | 적용 SQL을 안 돌렸거나 다른 Supabase 프로젝트에서 돌림 | 서버가 쓰는 DB(`ver2`)에서 `db/ver08_A단계_적용.sql` 실행 (1차 기록, 파일은 삭제됨) |

---

## 참고

- DB에 남은 테스트 데이터: 0단계 첫 실행 때 `lee@test.com`으로 만든 `4567890123` 회사 행이 있어요. 검증번호가 틀린 번호인데, 지금은 이런 번호로 가입이 안 되니 그대로 둬도 괜찮아요.
- 처음부터 다시 돌리려면 DB의 테스트 데이터를 비우고 0단계부터 순서대로 하면 돼요. 같은 이메일로 다시 가입하면 409가 나요.
