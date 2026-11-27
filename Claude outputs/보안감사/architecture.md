# club-site 구조 요약 (보안 감사 run-1)

기준 커밋 `03f42d9` (branch `psh_security`, 작업 트리 깨끗함). 이 문서는 코드를 읽어서만 만들었습니다. 비밀값은 키 이름과 줄 번호만 적었습니다.

## 1. 제품 · 사용자 · 지켜야 할 것

화물 운송 중개 서비스입니다. 화주가 운송 요청을 올리면 기사가 지원하거나 배정을 받습니다. 그 뒤 운행 기록, 운임, 정산, 평가, 반복 운송, 신고 · 제재가 이어집니다.

| 사용자 | 정해지는 곳 | 할 수 있는 일 |
|---|---|---|
| 손님 (로그인 안 함) | — | `/api/auth/**` (가입 3종 · 로그인 · 비밀번호 찾기 · `check-email`), `GET /api/policies/**`, `POST /api/requests/estimate` |
| COMPANY (화주: 회사 직원 또는 개인) | `is_requester` 표시 | `/api/requests/**`, `/api/recurring/**`, `/api/companies/**`, 신고 |
| 회사 안 역할 | `company_members` 의 ADMIN / DISPATCHER / REQUESTER / DRIVER | 서비스 코드에서 검사 |
| DRIVER (기사) | `is_driver` 표시 | 공개 요청 · 지원 · 배차 운행 · 차량 · 정산 조회 · 반복 운송 제안 |
| ADMIN (운영자) | DB의 `is_platform_admin` 표시. 코드로는 바꿀 수 없음 | `/api/admin/**` (정산 금액 바꾸기 · 지급, 신고 처리 · 제재, 반복 운송 생성) |

지켜야 할 자원:
- 운임과 정산 금액
- 개인정보 (이름 · 전화 · 주소 · 서류)
- 계정 인증 정보
- 회사 소유권
- 배차 상태
- 제재 상태
- 카카오 API 사용량
- 원격 Supabase DB

비교 대상: 일반적인 국내 화물 중개 · 배차 서비스 (화주 요청 → 기사 지원 · 배정 → 수수료 정산) 정도만 코드로 말할 수 있습니다.

## 2. 기술 · 배포

**백엔드**
- Spring Boot 4.1.2, Spring Security 7.x, jjwt 0.12.6, PostgreSQL. 스키마는 `db/*.sql` 로 관리하고 `ddl-auto=validate` 입니다.
- 설정 파일은 `backend/src/main/resources/application.properties` 하나뿐이고 프로필이 없습니다. `backend/.env` 를 있으면 읽습니다.
- `application.properties:7-9` 에는 원격 Supabase DB 주소 · 사용자 · 비밀번호의 기본값이 직접 적혀 있습니다.
- `application.properties:36` 에는 JWT 서명 키의 기본값이 직접 적혀 있습니다.

**프론트**
- React 19 + Vite 8.
- 토큰은 httpOnly 쿠키에 있고, JS 저장소에는 두지 않습니다.
- 개발 서버 전용 플러그인 `frontend/dev/routePreviewPlugin.js` 가 있습니다.

**배포 정보**
- `docker-compose.yml` 은 로컬 postgres 하나만 띄우고, 127.0.0.1 에 묶여 있습니다.
- Dockerfile, CI 워크플로, 실제 배포 설정은 저장소에 없습니다. 그래서 프록시 · TLS · 환경변수 값은 코드로 알 수 없습니다.

**테스트와 이번 감사의 제약**
- 테스트는 `backend/src/test/**` 에 있습니다. 내장 Postgres(zonky)를 쓰고, `support/Ver18SpringTest` 로 실제 HTTP 요청을 보냅니다. 카카오는 Mockito 로 대신합니다.
- 이번 감사에서는 OS 수준 격리 실행 환경이 없어서 (Docker 데몬 꺼짐) 코드를 하나도 실행하지 않았습니다.

## 3. 입력이 들어오는 곳과 중요한 흐름

- **HTTP 엔드포인트 약 115개.** 로그인 없이 부를 수 있는 것은 9개입니다.
- **업로드 2곳**
  - 기사 프로필 사진: multipart. `DriverProfileImageService` → `ProfileImageProcessor` 에서 다시 인코딩 → `LocalFileStorage` 에 저장 → `FileController` 로 내려줌.
  - 회사 차량 사진: base64 JSON. `CompanyVehiclePhotoStore` 가 DB bytea 로 저장.
- **바깥 HTTP:** `RoadRouteService` 가 카카오를 부릅니다. 호스트는 고정입니다. 사용량 상한은 호출한 다음에 검사합니다 (`RegistrationQuoteService:54-59`).
- **SQL:** JPQL 68개와 JdbcTemplate. 모두 값을 바인딩합니다. 정렬은 허용 목록으로만 받습니다.
- **스케줄러:** 배차 만료, 반복 운송 생성 · 제안 만료, 대기 알림, `TokenSessionLog` (1분마다 이메일을 로그에 씀).
- **검증 기능은 모두 가짜(mock)입니다.** `MockRegistry` · `MockVerifiers` 를 씁니다. 전화 인증 응답에 `demoCode` 로 인증번호가 그대로 담깁니다 (`PhoneVerificationServiceImpl:62`).

## 4. 신뢰 경계와 가장 강한 통제

**인증 (`JwtAuthFilter`)**
- 토큰은 Bearer 헤더나 쿠키에서 읽습니다.
- 서명과 만료를 검사합니다.
- 요청마다 DB 에서 status 가 ACTIVE 인지, `token_version` 이 맞는지 확인합니다.
- 권한(ROLE)은 DB 가 아니라 토큰의 `userType` 에서 가져옵니다.

**URL 권한 (`SecurityConfig:70-105`)**
- 경로 순서대로 권한을 매깁니다.

**CSRF (`csrf.spa()`)**
- 쿠키로 인증한 쓰기 요청에만 검사합니다. `/api/auth/**` 는 검사하지 않습니다.
- CORS 설정이 `SecurityConfig` 와 `WebConfig` 두 곳에 있습니다.

**자원별 권한**
- 서비스에서 `isOwnedBy` / `isDrivenBy` / `requireReviewer` / `AdminGuard` 로 검사합니다.
- 화주 쪽 범위가 엔드포인트마다 다릅니다. 상세 보기 · 취소 · 확정은 보낸 사람만 됩니다. 지원자 보기 · 배차는 회사 단위로 됩니다.

**관리자**
- `AdminGuard` 는 DB 를 다시 읽습니다. 다만 신고 · 제재 변경에만 쓰입니다.
- 정산과 반복 운송 생성은 토큰의 역할만 봅니다.

**회사 소유권 · 기사 소속**
- 사업자번호로 검증을 먼저 통과한 사람이 회사를 가집니다 (`CompanyVerificationServiceImpl:86-101`).
- 운송사 번호로 기사 검증을 통과하면 승인 없이 바로 ACTIVE 소속이 됩니다.

**횟수 제한**
- 모두 메모리에 있습니다. 로그인(이메일 단위), 전화 인증번호, 현재 비밀번호 확인, 신고에만 있습니다.
- `check-email`, 가입, 검증, `estimate` 에는 횟수 제한이 없습니다.

## 5. 출발 경로

전부 `backend/src/main/java/com/bootcamp/backend/` 아래입니다.
- `config/SecurityConfig.java`
- `common/security/*`
- `user/**`
- `verification/**`
- `request/**`
- `assignment/**`
- `recurring/**`
- `vehicle/**`
- `settlement/**`
- `report/**`
- `rating/**`
- `notification/**`
- `file/**`

그 밖에 `backend/src/main/resources/application.properties`, `frontend/src/**`, `frontend/dev/**`, `docker-compose.yml`, `db/*seed*.sql`.

## 6. 이전 실행

- 이 스킬로 만든 이전 감사 기록(ledger)은 없습니다. 그래서 처음부터 전부 봅니다.
- 손으로 쓴 보안 계획 `Claude outputs/3차_계획서/02_보안.md` 와 커밋 14-2 · 14-5 · 14-9 · 14-12 · 14-14 는 우선순위를 정할 때만 참고했습니다. 그 내용 때문에 점검을 빼지는 않았습니다.

## 7. 고른 보조 지침

| 파일 | 고른 이유 |
|---|---|
| `WEB-PROTOCOL-AND-AUTH.md` | JWT, 쿠키, CSRF, 비밀번호 재설정, 계정 연결 (회사 · 기사 소속) |
| `DATA-ISOLATION-AND-LIFECYCLE.md` | 화주 · 회사 · 기사 사이의 객체 소유권, 탈퇴 · 제재 이후의 상태, 로그와 열거 |
| `CLIENT-SIDE.md` | SPA, CORS, 브라우저 저장소, 화면 이동 |
| `RESOURCE-EXHAUSTION-AND-AVAILABILITY.md` | 이미지 디코딩, 카카오 사용량, 로그인 없이 시킬 수 있는 일 |
| `SUPPLY-CHAIN-AND-RELEASE.md` | 의존성 잠금, Gradle wrapper, 개발 서버 플러그인 |
| `CLOUD-AND-DEPLOYMENT.md` | 커밋된 DB 접속 정보와 서명 키 (설정 · 비밀값 수명) |

| 파일 | 빼는 이유 |
|---|---|
| `AI-AND-LLM.md` | LLM 기능 없음 |
| `MEMORY-SAFETY-AND-BINARY.md` | 네이티브 코드 없음 |
| `PROTOCOLS-RPC-AND-MESSAGING.md` | RPC · 메시지 큐 · 웹소켓 없음 |
| `DESKTOP-MOBILE-AND-LOCAL-IPC.md` | 앱 · IPC 없음 |
