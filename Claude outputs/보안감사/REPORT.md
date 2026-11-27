# club-site 보안 감사 보고서 (run-1, 중간 종료)

- 기준: `psh_security` 브랜치, 커밋 `03f42d9`.
- 방식: 코드만 읽었고, 아무것도 실행하지 않았습니다. Docker가 꺼져 있어 격리된 실행 환경이 없었습니다.
- 진행 범위:
  - 3단계 독립 재검토까지 마쳤습니다. 후보 27개를 각각 다른 에이전트가 다시 읽고 판정했습니다.
  - 마지막 범위 점검에서도 빠진 곳은 없었습니다.
  - 5단계 최종 재검토는 요청에 따라 하지 않았습니다.
- 심각도: 실행으로 재현하지 않은 추정치입니다. 배포 설정(환경변수, 프록시, Supabase 설정)에 따라 달라질 수 있습니다.
- 비밀값: 이 문서에는 비밀값을 적지 않았습니다. 키 이름과 줄 번호만 적었습니다.
- 경로: 모두 `backend/src/main/java/com/bootcamp/backend/` 기준입니다. `db/`, `resources/`, `frontend/`로 시작하는 경로는 저장소 기준입니다.

## 1. 재확인까지 끝난 것 (25건)

### 높음 (4건)

| # | 문제 | 위치 | 고치는 방향 |
|---|---|---|---|
| 1 | JWT 서명 키의 기본값이 저장소에 있습니다. `JWT_SECRET`이 없으면 이 값으로 서명하고, 권한은 토큰에 적힌 대로 믿습니다. 그래서 누구나 관리자 토큰을 만들 수 있습니다. | `resources/application.properties:36`, `common/security/JwtAuthFilter.java:112` | 기본값을 지우고, 값이 없으면 서버가 뜨지 않게 합니다. 권한은 DB에서 다시 읽습니다. 키를 바꿉니다. |
| 2 | 원격 Supabase DB의 주소·계정·비밀번호가 기본값으로 커밋되어 있습니다. git 기록에도 남아 있습니다. | `resources/application.properties:7-9` | 비밀번호를 바로 바꿉니다. 기본값을 지우고 환경변수를 필수로 만듭니다. |
| 3 | 시드의 플랫폼 관리자 계정 비밀번호가 저장소에 공개되어 있습니다. 문서에 따르면 공유 DB에도 같은 계정이 들어 있습니다. | `db/화물_ver18_seed.sql:37`, `frontend/src/components/auth/demoAccounts.js:8` | 공유 DB에서 이 계정의 비밀번호를 바꾸거나 계정을 지웁니다. 시드는 로컬 DB에만 넣습니다. |
| 4 | 공유 Supabase의 public 테이블 27개에 행 단위 접근 제한(RLS)이 없고, 권한 회수도 없습니다. Data API가 켜져 있으면 anon 키만으로 users 같은 테이블을 읽고 쓸 수 있습니다. 앱을 거치지 않습니다. | `db/화물_ver19.sql:1275-1277` | 모든 테이블에 RLS를 켜거나 anon/authenticated 권한을 `REVOKE`합니다. 대시보드 Security Advisor로 확인합니다. |

### 중간 (14건)

| # | 문제 | 위치 | 고치는 방향 |
|---|---|---|---|
| 5 | 관리자 권한을 DB에서 해제해도, 이미 받은 토큰과 자동 갱신으로 정산 변경·지급 권한이 남습니다. | `common/security/JwtProvider.java:76`, `settlement/controller/AdminSettlementController.java:40` | 요청마다 DB의 권한으로 판단합니다. 정산 쪽에도 `AdminGuard`를 적용합니다. |
| 6 | 공개된 등록 정보(사업자번호·대표자명·개업일)만 알면 처음 낸 사람이 회사를 갖습니다. 기존 직원은 내보내집니다. | `verification/service/CompanyVerificationServiceImpl.java:75,98` | 대표자 본인 확인이나 서류 심사를 추가합니다. |
| 7 | 회사 인증에 시도 횟수 제한이 없습니다. 실패하면 어느 항목이 틀렸는지 알려 줘서 개업일을 하나씩 맞춰 볼 수 있습니다. | `verification/verifier/MockVerifiers.java:146-150` | 시도 횟수를 제한하고, 실패 메시지를 하나로 합칩니다. |
| 8 | 전화 인증번호를 요청한 사람에게 응답으로 돌려줍니다(`demoCode`). 그래서 전화기를 가지고 있는지 확인되지 않습니다. | `verification/service/PhoneVerificationServiceImpl.java:62` | 시연 설정에서만 돌려주고, 실제로는 SMS로 보냅니다. |
| 9 | 로그인 상태만 있으면 비밀번호 없이 전화번호·이름을 바꿀 수 있습니다. 그다음 비밀번호 찾기로 계정을 가져갈 수 있습니다. | `user/service/UserServiceImpl.java:70,89` | 전화번호·이름을 바꿀 때도 현재 비밀번호를 확인합니다. |
| 10 | 기사가 운송사 소속이 될 때 운송사 승인 없이 바로 소속(ACTIVE)이 됩니다. 명단 대조도 이름만 봅니다. | `verification/service/DriverVerificationServiceImpl.java:126`, `user/entity/CompanyMember.java:104` | 운송사 승인(PENDING → ACTIVE) 단계를 거치게 하고, 이름보다 강한 식별자로 대조합니다. |
| 11 | 기사의 본인 사업자 연결이 다른 계정이 만든 미인증 회사 행을 그대로 다시 씁니다. 정산 받는 곳이 그 행이 됩니다. | `verification/service/DriverVerificationServiceImpl.java:185` | 재사용할 때 회사를 승인하고, 이름을 등록 정보대로 바꾸고, 미인증 관리자를 내보냅니다. |
| 12 | 회사 관리자가 검증 없이 차량 번호를 스스로 승인할 수 있습니다. 진짜 차주는 그 번호를 등록하지 못하게 됩니다. | `vehicle/service/CompanyVehicleService.java:84` | 승인할 때 등록 정보 대조와 소유 규칙을 돌리거나, 플랫폼이 심사합니다. |
| 13 | 화주가 자기 차량을 빌려주면 외부 기사의 정산 받는 곳이 그 화주 회사로 기록됩니다. | `assignment/service/AssignmentCreator.java:56`, `settlement/entity/Settlement.java:104` | 정산 받는 곳은 기사가 실제 소속된 회사 또는 기사 본인으로 정합니다. |
| 14 | 차단 API에 아무 회원 번호나 넣으면 그 사람의 실명이 응답에 나옵니다. 차단을 풀었다 걸었다 하며 전체 명단을 뽑을 수 있습니다. | `user/service/UserBlockService.java:46`, `user/dto/BlockResponse.java:11` | 응답에서 이름을 빼거나, 거래한 적이 있는 상대만 차단할 수 있게 합니다. |
| 15 | 반복 운송의 선호 기사로 아무 기사 번호나 넣을 수 있습니다. 응답에 그 기사의 이름이 나옵니다. | `recurring/service/RecurringService.java:161`, `recurring/dto/RecurringResponse.java:28` | 원본 운송의 기사나 우리 회사 기사로만 제한합니다. |
| 16 | 카카오 API를 호출한 다음에야 사용량 상한을 검사합니다. 상한을 넘은 요청도 카카오 사용량을 씁니다. | `request/service/RegistrationQuoteService.java:54,59,88,95` | 상한 검사를 호출 앞으로 옮기고, 사용자별 요청 횟수를 제한합니다. |
| 17 | 모든 사용자가 견적 캐시 1만 개를 함께 씁니다. 가짜 계정으로 채우면 다른 화주는 견적을 받을 수 없습니다. | `request/service/RegistrationQuoteService.java:95` | 사용자·회사별로 칸을 나누고, 가입을 제한합니다. |
| 18 | 로그인 없이 가입·로그인할 때, 비밀번호 해시 계산 동안 DB 연결 2개 중 하나를 붙잡고 있습니다. | `user/service/AuthServiceImpl.java:41,170` | 해시를 트랜잭션 밖에서 계산하고, 가입 횟수를 제한합니다. |
| 19 | 짐 목록(`cargoItems`) 개수에 제한이 없어서, 견적 요청 하나로 계산량을 크게 늘릴 수 있습니다. | `request/service/FareAllocationOptimizer.java:81` | 목록 크기에 `@Size`를 붙이고, `restore`도 작업 한도에 셉니다. |

### 낮음 (7건)

| # | 문제 | 위치 | 고치는 방향 |
|---|---|---|---|
| 20 | 반복 운송 제안이 차단 관계를 무시하고 보내집니다. 주소·운임이 담깁니다. | `recurring/service/RecurringOfferService.java:68-80` | 제안을 만들 때와 선호 기사를 지정할 때 차단 여부를 확인합니다. |
| 21 | 시도 횟수 키는 Java 소문자로 만들고 계정 조회는 SQL `upper()`로 해서 둘이 다릅니다. 그래서 특수 문자 변형마다 시도 횟수가 따로 셀 수 있습니다. DB 설정에 따라 달라집니다. | `user/service/LoginAttemptLimiter.java:69` | 조회해서 찾은 계정 ID를 키로 씁니다. |
| 22 | 로그인 이메일에 길이 제한이 없습니다. 아주 긴 값이 시도 기록 메모리에 계속 남습니다. | `user/dto/LoginRequest.java:11` | `@Email @Size(max=255)`를 붙이고, 시간으로 지우는 캐시로 바꿉니다. |
| 23 | 차량 사진을 DB 트랜잭션 안에서 디코딩합니다. 그동안 DB 연결 2개 중 하나를 붙잡습니다. | `vehicle/service/CompanyVehicleService.java:19,75` | 기사 사진처럼 트랜잭션 전에 디코딩합니다. |
| 24 | 프로그레시브 JPEG의 스캔 수나 디코딩 시간에 제한이 없습니다. | `file/ProfileImageProcessor.java:87-91` | 패스 수를 제한하고, 디코딩에 시간 한도를 둡니다. |
| 25 | 메모·화물 설명에 길이 제한이 없고, 차량 수만큼 복사해 저장합니다. | `request/dto/ShipmentCreateRequest.java:81,113,128` | `@Size`를 붙이고, 앱 전체에 요청 본문 크기 상한을 둡니다. |

## 2. 재확인 못 한 후보 (미확인)

- 없음. 후보 27개 모두 독립 재검토를 마쳤습니다.
- 다만 25건 모두 실행으로 재현하지는 못했습니다. 배포 설정에 달린 것은 `findings.json`의 `blockers`에 적어 두었습니다.
- 재검토에서 기각된 후보가 2건 있습니다.
  - 로그인 시도 제한을 동시 요청으로 우회: DB 연결이 2개뿐이라 많아야 1회만 더 시도할 수 있습니다.
  - 차량 사진이 다른 회사로 넘어감: 다시 인코딩된 사진이 원래 차주에게 가는 것이라 피해가 없습니다.

## 3. 안전하다고 확인된 영역

- URL 역할 규칙과 컨트롤러 115개 매핑의 일치 (빠지거나 가려진 경로 없음)
- CSRF 검사 (쿠키 인증 쓰기 요청), CORS 출처 목록
- JWT 서명 검증, 토큰 버전·계정 상태 확인, 로그아웃·비밀번호 변경·탈퇴·제재 때 토큰 무효화
- 화주 쪽 권한: 요청 상세·취소·목록, 지원자 보기·선택, 직접 배차, 방문·완료 확인
- 기사 쪽 권한: 공개 요청·지원, 운행 단계, 수락·거절·취소, 정산 조회, 반복 운송 제안 응답
- 평가, 알림, 신고·이의제기 권한 (신고·제재 변경은 관리자 권한을 DB에서 다시 확인함)
- 회사 멤버 승인, 회사 차량 관리 권한, 차량 예약
- 배차 상태 전이와 동시 처리 (행 잠금 + 유니크 인덱스), 정산 1회 생성
- 운임은 서버에서 계산, 정산 상태 순서, 숫자 조작 방지
- 반복 운송 생성 중복 방지, 예외(건너뛰기) 처리
- SQL 인젝션 (모든 값 바인딩, 정렬 허용 목록, LIKE 이스케이프)
- 정책 파일 경로, 프로필 파일 경로 (경로 조작 불가)
- 오류 응답에 내부 정보가 나가지 않음
- 비밀번호 찾기 응답이 계정 존재 여부와 상관없이 같음
- 프론트엔드: XSS 경로 없음, 토큰은 httpOnly 쿠키에만 보관, 로그인 뒤 이동은 앱 안에서만, 개발 서버 플러그인 보호
- npm lockfile 무결성, Maven Central만 사용

## 4. 남긴 파일과 주의

- 같은 폴더의 파일: `findings.json`(기록 27건, 검사 통과), `coverage-ledger.json`(점검 단위 45개, 검사 통과), `architecture.md`, `run-metadata.json`.
- `run_status`는 `incomplete`입니다. 5단계 최종 재검토를 하지 않았기 때문입니다.
- 이 폴더는 `.gitignore`에 들어 있지 않습니다. 커밋하면 위 취약점 정보가 저장소에 올라갑니다.
- 1~3번(비밀값·관리자 계정)은 코드를 고치는 것과 별개로, 공유 DB 비밀번호와 계정부터 먼저 바꿔야 합니다.
