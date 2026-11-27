# 02 보안 — 근거 모음 (사실만)

> 작성 2026-11-17 · 브랜치 `dev` · 읽기 전용 조사 결과. 권고 · 우선순위 · 심각도 · 의견은 넣지 않음.
> "확인 포인트:" 줄은 확인할 거리만 적은 것이며 판정이 아님.
> 비밀값(DB 비밀번호 · JWT 키 · 시드 비밀번호)은 옮기지 않음 → "(값 있음, 가림)".
> `02_보안_설계.md` 1장에 이미 있는 내용은 되풀이하지 않고 "→ 설계 1-x" 로 가리킴.

**줄임말**
- `BE/` = `backend/src/main/java/com/bootcamp/backend/`
- `SC` = `BE/config/SecurityConfig.java`
- `설정` = `backend/src/main/resources/application.properties`
- 표 안의 파일 이름은 `BE/` 아래에서 하나뿐이라 경로를 줄여 씀 (예: `ShipmentController:69` = `BE/request/controller/ShipmentController.java:69`)

---

## 02-1. 모든 API 표

**합계: 91개** (`@GetMapping` · `@PostMapping` · `@PatchMapping` · `@DeleteMapping` 91건, `@RestController` 24개. `@PutMapping` 0건)

역할 규칙 (요약, 모두 `SC`):
- 로그인 없이: `/api/auth/**` `:70`, `GET /api/policies/**` `:72`, `POST /api/requests/estimate` `:77`, `OPTIONS /**` `:68`
- DRIVER: `/api/verifications/driver` `:74`, `/api/requests/open/**` `:79`, `/api/vehicles/**` · `/api/drivers/**` `:80`, `POST /api/requests/*/applications` `:81`, `/api/applications/me` · `/api/applications/*/withdraw` `:82`, `/api/assignments/**` `:87`, `/api/settlements/**` `:89`, `/api/offers/**` `:98`
- COMPANY: `/api/verifications/company` `:75`, `POST /api/applications/*/select|reject` `:84-85`, `/api/requests/**` `:92`, `/api/companies/**` `:94`, `/api/recurring/**` `:96`
- ADMIN: `/api/admin/**` `:90` (같은 줄이 `:100` 에 한 번 더)
- 그 밖: 로그인만 `:101`
- 역할 값은 토큰의 `userType` (`JwtAuthFilter.java:75`). `userType` = 관리자 > 기사 > 화주 순 계산 (`BE/user/entity/User.java:150-155`) → `is_driver` 와 `is_requester` 가 둘 다 참인 회원은 ROLE_DRIVER 하나만 가짐.

| # | method | path | controller:line | 로그인 | 역할 확인 (where) | 소유자 확인 (how) | 경로·본문의 ID | 확인 포인트 |
|---|---|---|---|---|---|---|---|---|
| 1 | POST | /api/admin/recurring/generate | AdminRecurringController:26 | 예 | ADMIN `SC:90` | 없음 (전체 규칙 실행) `RecurringGenerationService.java:42-62` | `?date` | 확인 포인트: 관리자 작업 기록 칸 없음 (→ 설계 1-2) |
| 2 | GET | /api/admin/settlements | AdminSettlementController:30 | 예 | ADMIN `SC:90` | 없음 (전체 목록) `SettlementServiceImpl.java:81-85` | `?status` | 확인 포인트: 잘못된 status 값이 400 메시지에 그대로 실림 `SettlementServiceImpl.java:146` |
| 3 | POST | /api/admin/settlements/{settlementId}/fare | AdminSettlementController:39 | 예 | ADMIN | 없음. `findByIdForUpdate` 잠금만 `SettlementServiceImpl.java:127-130` | settlementId, body `fareAmount` | 확인 포인트: `fareAmount` 하한(≥0)만, 상한 없음 `FareChangeRequest.java:10` |
| 4 | POST | /api/admin/settlements/{settlementId}/confirm | AdminSettlementController:45 | 예 | ADMIN | 없음 | settlementId | — |
| 5 | POST | /api/admin/settlements/{settlementId}/pay | AdminSettlementController:50 | 예 | ADMIN | 없음 | settlementId | — |
| 6 | POST | /api/admin/settlements/{settlementId}/hold | AdminSettlementController:56 | 예 | ADMIN | 없음 | settlementId, body reason | — |
| 7 | POST | /api/admin/settlements/{settlementId}/cancel | AdminSettlementController:64 | 예 | ADMIN | 없음 | settlementId, body reason | — |
| 8 | GET | /api/applications/me | ApplicationController:49 | 예 | DRIVER `SC:82` | 로그인 회원의 driverId 로만 조회 `ApplicationServiceImpl.java:138-143` | `?status&page&size` | — |
| 9 | POST | /api/applications/{shipmentApplicationId}/reject | ApplicationReviewController:53 | 예 | COMPANY `SC:84-85` | `findReviewRef` → `ReviewSupport.requireReviewer` (개인 요청 = 보낸 사람, 회사 요청 = ACTIVE ADMIN·DISPATCHER) `ApplicationReviewServiceImpl.java:209-211`, `ReviewSupport.java:83-95` | shipmentApplicationId | — |
| 10 | POST | /api/applications/{shipmentApplicationId}/select | ApplicationReviewController:44 | 예 | COMPANY `SC:84-85` | 위와 같음 `ApplicationReviewServiceImpl.java:156-158` + 차단 관계면 404 `:172-174` | shipmentApplicationId, body `vehicleId` | 확인 포인트: body `vehicleId` 는 기사의 쓸 수 있는 차 안에서만 고름 `EligibilityService.java:124-125` |
| 11 | POST | /api/applications/{shipmentApplicationId}/withdraw | ApplicationController:41 | 예 | DRIVER `SC:82` | 쿼리 조건 `a.driver.user.userId = :userId` (남의 것 404) `ShipmentApplicationRepository.java:64-67` | shipmentApplicationId | — |
| 12 | GET | /api/assignments/current | AssignmentController:48 | 예 | DRIVER `SC:87` | 로그인 회원의 driverId `AssignmentServiceImpl.java:65-69` | — | — |
| 13 | GET | /api/assignments/pending | AssignmentDecisionController:36 | 예 | DRIVER | 로그인 회원의 driverId `AssignmentDecisionServiceImpl.java:231-239` | — | 확인 포인트: 응답에 상·하차 담당자 연락처 포함 (02-7) |
| 14 | POST | /api/assignments/{assignmentId}/accept | AssignmentDecisionController:41 | 예 | DRIVER | `findDecisionRef(id, userId)` 내 배차만, 아니면 404 `ShipmentAssignmentRepository.java:94-99`, `AssignmentDecisionServiceImpl.java:287-290` | assignmentId | — |
| 15 | POST | /api/assignments/{assignmentId}/cancel | AssignmentDecisionController:60 | 예 | DRIVER | 위와 같음 `AssignmentDecisionServiceImpl.java:151` | assignmentId, body reason | `@Valid` 없음 (서비스가 500자 검사) `AssignmentDecisionController.java:57-58` |
| 16 | POST | /api/assignments/{assignmentId}/complete | AssignmentController:97 | 예 | DRIVER | `lockMine`: 잠금 조회 + `isDrivenBy` (404 / 403) `TripServiceImpl.java:455-462` | assignmentId, body operations[].cargoItemId | 확인 포인트: 없는 번호 404 · 남의 번호 403 으로 응답이 다름 |
| 17 | POST | /api/assignments/{assignmentId}/depart | AssignmentController:59 | 예 | DRIVER | `lockMine` `TripServiceImpl.java:90` | assignmentId | 위와 같음 |
| 18 | POST | /api/assignments/{assignmentId}/pickup | AssignmentController:90 | 예 | DRIVER | `lockMine` `TripServiceImpl.java:192` | assignmentId | 위와 같음 |
| 19 | GET | /api/assignments/{assignmentId}/rating | RatingController:35 | 예 | DRIVER `SC:87` | `findWithAllBy…` + `isDrivenBy` (404 / 403) `RatingServiceImpl.java:122-129` | assignmentId | — |
| 20 | POST | /api/assignments/{assignmentId}/rating | RatingController:41 | 예 | DRIVER | 위와 같음 + 완료 확인 `RatingServiceImpl.java:46-50` | assignmentId | — |
| 21 | POST | /api/assignments/{assignmentId}/reject | AssignmentDecisionController:48 | 예 | DRIVER | `findDecisionRef` 내 배차만 404 `AssignmentDecisionServiceImpl.java:129` | assignmentId, body reason | — |
| 22 | POST | /api/assignments/{assignmentId}/visits/{executionId}/arrive | AssignmentController:72 | 예 | DRIVER | `lockMine` + 그 배차의 지점 목록 안에서만 executionId 찾음 `TripServiceImpl.java:114-116` `:332-345` | assignmentId, executionId | — |
| 23 | POST | /api/assignments/{assignmentId}/visits/{executionId}/complete | AssignmentController:80 | 예 | DRIVER | 위와 같음 `TripServiceImpl.java:124-126` | assignmentId, executionId, body operations[].cargoItemId | 확인 포인트: 보낸 수량 · 무게는 계획과 다르면 메모만 요구 `TripServiceImpl.java:267-295` |
| 24 | GET | /api/assignments/{assignmentId}/visits | AssignmentController:66 | 예 | DRIVER | `findWithAllBy…` + `isDrivenBy` (404 / 403) `TripServiceImpl.java:103-109` | assignmentId | — |
| 25 | GET | /api/assignments/{assignmentId} | AssignmentController:53 | 예 | DRIVER | 위와 같음 `AssignmentServiceImpl.java:78-85` | assignmentId | — |
| 26 | GET | /api/assignments | AssignmentController:39 | 예 | DRIVER | 로그인 회원의 driverId `AssignmentServiceImpl.java:45-61` | `?filter&page&size` | 확인 포인트: 취소 · 거절된 배차도 담당자 연락처 포함해 내려감 (02-7) |
| 27 | GET | /api/auth/check-email | AuthController:84 | 아니오 | 없음 `SC:70` | — | `?email` | 확인 포인트: `email` 빠지면 처리할 예외 처리기가 없음 (02-4) |
| 28 | POST | /api/auth/login | AuthController:61 | 아니오 | 없음 | — | body email | → 설계 1-5 (횟수 제한) |
| 29 | POST | /api/auth/password-reset/confirm | AuthController:77 | 아니오 | 없음 | 서버 메모리의 인증번호 기록과 이메일+번호 키로 맞춤 `PasswordResetService.java:70-97` | body email, phone, code | — |
| 30 | POST | /api/auth/password-reset/request | AuthController:70 | 아니오 | 없음 | — | body email, phone | — |
| 31 | POST | /api/auth/signup/company | AuthController:42 | 아니오 | 없음 | — | body businessNumber | 확인 포인트: 인증 전 회사 행이 있으면 그 행에 OWNER 소속이 추가됨 `AuthServiceImpl.java:85-87` |
| 32 | POST | /api/auth/signup/driver | AuthController:54 | 아니오 | 없음 | — | — | — |
| 33 | POST | /api/auth/signup/personal | AuthController:48 | 아니오 | 없음 | — | — | — |
| 34 | DELETE | /api/blocks/{userId} | BlockController:48 | 예 | 로그인만 `SC:101` | 쿼리 조건 blocker = 로그인 회원 `UserBlockService.java:59-64` | userId (차단당한 사람) | — |
| 35 | GET | /api/blocks | BlockController:34 | 예 | 로그인만 | blocker = 로그인 회원 `UserBlockService.java:67-71` | — | — |
| 36 | POST | /api/blocks | BlockController:40 | 예 | 로그인만 | 본인 차단 400, 없는 회원 404 `UserBlockService.java:41-56` | body userId | 확인 포인트: 대상 회원의 역할 · 상태 · 관계 확인 없음, 응답에 대상 이름 포함 |
| 37 | POST | /api/companies/me/members/{companyMemberId}/approve | CompanyMemberController:38 | 예 | COMPANY `SC:94` + 회사 ADMIN `CompanyMemberService.java:60-68` | 같은 회사 + DRIVER 역할인 행만, 아니면 404 `CompanyMemberService.java:71-80` | companyMemberId | — |
| 38 | POST | /api/companies/me/members/{companyMemberId}/reject | CompanyMemberController:44 | 예 | 위와 같음 | 위와 같음 | companyMemberId | — |
| 39 | GET | /api/companies/me/members | CompanyMemberController:32 | 예 | 위와 같음 | 내 회사 id 로만 조회 `CompanyMemberService.java:34-39` | `?status` | 응답에 기사 이메일 · 연락처 (02-7) |
| 40 | PATCH | /api/drivers/me/drivable | DriverController:26 | 예 | DRIVER `SC:80` | 로그인 회원 `UserServiceImpl.java:92-96` | — | — |
| 41 | POST | /api/notifications/read-all | NotificationController:50 | 예 | 로그인만 | 쿼리 조건 user = 로그인 회원 `NotificationRepository.java:27-29` | — | — |
| 42 | GET | /api/notifications/unread-count | NotificationController:39 | 예 | 로그인만 | 위와 같음 `NotificationInboxService.java:41-44` | — | — |
| 43 | POST | /api/notifications/{notificationId}/read | NotificationController:44 | 예 | 로그인만 | `findById` 후 user 비교 (404 / 403) `NotificationInboxService.java:47-55` | notificationId | 확인 포인트: 없는 번호 404 · 남의 번호 403 |
| 44 | GET | /api/notifications | NotificationController:30 | 예 | 로그인만 | 쿼리 조건 user = 로그인 회원 `NotificationInboxService.java:31-39` | `?unreadOnly&page&size` | — |
| 45 | GET | /api/offers/me | DriverOfferController:34 | 예 | DRIVER `SC:98` | 쿼리 조건 `o.driver.user.userId = :userId` `RecurringShipmentOfferRepository.java:28-35` | — | — |
| 46 | POST | /api/offers/{offerId}/accept | DriverOfferController:40 | 예 | DRIVER | `requireMyOfferRef` (없음 404, 남의 것 403) `RecurringOfferService.java:147-154` + 잠근 뒤 다시 `:156-170` | offerId | — |
| 47 | POST | /api/offers/{offerId}/reject | DriverOfferController:48 | 예 | DRIVER | `requireMyOpenOffer` (404 / 403) `RecurringOfferService.java:141-144` `:181-184` | offerId | — |
| 48 | GET | /api/policies/{type} | PolicyController:25 | 아니오 | 없음 `SC:72` | — | type, `?version` | 버전 값 정규식 검사 `PolicyService.java:28` `:39` |
| 49 | POST | /api/recurring/{recurringId}/end | RecurringController:78 | 예 | COMPANY `SC:96` | `myRule`: 잠금 + `createdByUser` 비교 (404 / 403) `RecurringService.java:118-125` | recurringId | — |
| 50 | DELETE | /api/recurring/{recurringId}/exceptions/{exceptionId} | RecurringExceptionController:46 | 예 | COMPANY | `lockedRule` (만든 사람) + `findByExceptionIdAndRecurring_RecurringId` `RecurringExceptionService.java:97-105` `:166-180` | recurringId, exceptionId | — |
| 51 | GET | /api/recurring/{recurringId}/exceptions | RecurringExceptionController:33 | 예 | COMPANY | `findById` + `checkOwner` (404 / 403) `RecurringExceptionService.java:48-55` | recurringId | — |
| 52 | POST | /api/recurring/{recurringId}/exceptions | RecurringExceptionController:39 | 예 | COMPANY | `lockedRule` `RecurringExceptionService.java:58` | recurringId | — |
| 53 | POST | /api/recurring/{recurringId}/pause | RecurringController:64 | 예 | COMPANY | `myRule` `RecurringService.java:86` | recurringId | — |
| 54 | POST | /api/recurring/{recurringId}/resume | RecurringController:70 | 예 | COMPANY | `myRule` `RecurringService.java:95` | recurringId | — |
| 55 | PATCH | /api/recurring/{recurringId} | RecurringController:57 | 예 | COMPANY | `myRule` `RecurringService.java:72` | recurringId, body preferredDriverId | 확인 포인트: preferredDriverId 는 "승인 + ACTIVE 기사" 인지만 봄 `RecurringService.java:153-162` |
| 56 | GET | /api/recurring | RecurringController:43 | 예 | COMPANY | 쿼리 조건 `createdByUser.userId` `RecurringShipmentRepository.java:20-26` | — | 응답에 우선 기사 이름 |
| 57 | POST | /api/recurring | RecurringController:48 | 예 | COMPANY | 원본 요청 `isOwnedBy` (보낸 사람) `RecurringService.java:49-53` | body templateShipmentId, preferredDriverId | 확인 포인트: 원본 요청의 상태(취소 등)는 보지 않음; preferredDriverId 위와 같음 |
| 58 | POST | /api/requests/estimate | ShipmentController:40 | 아니오 | 없음 `SC:77` | — | — | → 설계 1-3. 확인 포인트: `int` 계산 범위 (02-3) |
| 59 | GET | /api/requests/open/{shipmentId} | OpenRequestController:36 | 예 | DRIVER `SC:79` | 공개 조건(REQUESTED·상차 전·차단 아님) 또는 내 배차일 때만, 아니면 404 `AcceptServiceImpl.java:114-123` `:180-186` | shipmentId | — |
| 60 | GET | /api/requests/open | OpenRequestController:28 | 예 | DRIVER | 공개 조건 + 차단 제외 쿼리 `ShipmentRepository.java:67-114` | `?sort&page&size` | 목록 칸에 메모 · notes · 회사명 (02-7) |
| 61 | GET | /api/requests/summary | ShipmentController:64 | 예 | COMPANY `SC:92` | 쿼리 조건 sender = 로그인 회원 `ShipmentServiceImpl.java:507-518` | — | — |
| 62 | POST | /api/requests/{shipmentId}/applications | ApplicationController:32 | 예 | DRIVER `SC:81` | 대상 행 공개 조건 + 차단 아님, 아니면 404 `ApplicationServiceImpl.java:88-92` | shipmentId, body vehicleId | body vehicleId 는 내 쓸 수 있는 차 안에서만 `EligibilityService.java:124-125` |
| 63 | GET | /api/requests/{shipmentId}/applications | ApplicationReviewController:36 | 예 | COMPANY `SC:92` | `support.canView`: 보낸 사람 또는 그 회사 ACTIVE 소속 누구나 (404 / 403) `ApplicationReviewServiceImpl.java:95-99`, `ReviewSupport.java:74-77` | shipmentId | 확인 포인트: 보기 권한(회사 소속 누구나)과 다른 화주 API(보낸 사람만)의 기준이 다름 |
| 64 | GET | /api/requests/{shipmentId}/assignable-drivers | DirectAssignmentController:48 | 예 | COMPANY | `requireAssignable`: 404 → `requireReviewer` 403 → 개인 요청 400 `DirectAssignmentServiceImpl.java:167-175` | shipmentId | — |
| 65 | POST | /api/requests/{shipmentId}/assignments/{assignmentId}/cancel | DirectAssignmentController:58 | 예 | COMPANY | `findCancelRef(shipmentId, assignmentId)` 짝 확인 404 → `requireReviewer` 403 `AssignmentDecisionServiceImpl.java:174-176` | shipmentId, assignmentId | — |
| 66 | POST | /api/requests/{shipmentId}/assignments | DirectAssignmentController:38 | 예 | COMPANY | `requireAssignable` + 기사가 그 회사 ACTIVE·DRIVER 소속인지 `CompanyDispatchRepository.java:57-63`, `DirectAssignmentServiceImpl.java:85-90` | shipmentId, body driverId, vehicleId | — |
| 67 | POST | /api/requests/{shipmentId}/cancel | ShipmentController:76 | 예 | COMPANY | 잠금 조회 + `isOwnedBy` (404 / 403) `ShipmentServiceImpl.java:493-498` | shipmentId | 회사 소속 다른 담당자는 403 |
| 68 | POST | /api/requests/{shipmentId}/confirm | TripShipperController:39 | 예 | COMPANY | 잠금 조회 + `isOwnedBy` (404 / 403) `TripServiceImpl.java:160-165` | shipmentId | 같은 회사 다른 담당자는 403 |
| 69 | GET | /api/requests/{shipmentId}/rating | RatingController:50 | 예 | COMPANY | `findById` + `isOwnedBy` (404 / 403) `RatingServiceImpl.java:131-138` | shipmentId | — |
| 70 | POST | /api/requests/{shipmentId}/rating | RatingController:56 | 예 | COMPANY | 위와 같음 + 완료 배차 `RatingServiceImpl.java:140-148` | shipmentId | — |
| 71 | GET | /api/requests/{shipmentId}/visits | TripShipperController:32 | 예 | COMPANY | `findById` + `isOwnedBy` (404 / 403) `TripServiceImpl.java:146-151` | shipmentId | — |
| 72 | GET | /api/requests/{shipmentId} | ShipmentController:69 | 예 | COMPANY | `getOwnedShipment` (404 / 403) `ShipmentServiceImpl.java:520-527` | shipmentId | 확인 포인트: 없는 번호 404 · 남의 번호 403; 회사 다른 담당자 403 (→ 01 6장) |
| 73 | POST | /api/requests | ShipmentController:45 | 예 | COMPANY | 보낸 사람 = 로그인 회원, 인증 확인 `ShipmentServiceImpl.java:130-143` | body pickupLocationId, deliveryLocationId | 확인 포인트: 주소록 id 소유 확인 없음 (02-3) |
| 74 | GET | /api/requests | ShipmentController:55 | 예 | COMPANY | 쿼리 조건 sender = 로그인 회원 `ShipmentServiceImpl.java:444-451` | `?status&page&size` | — |
| 75 | GET | /api/settlements/me | SettlementController:26 | 예 | DRIVER `SC:89` | 로그인 회원의 driverId `SettlementServiceImpl.java:72-78` | `?page&size` | — |
| 76 | POST | /api/users/me/logout | UserController:55 | 예 | 로그인만 | 로그인 회원 | — | — |
| 77 | PATCH | /api/users/me/password | UserController:74 | 예 | 로그인만 | 로그인 회원 + 현재 비밀번호 `UserServiceImpl.java:107-112` | — | 현재 비밀번호 틀림 횟수 제한 없음 (02-5) |
| 78 | POST | /api/users/me/withdraw | UserController:64 | 예 | 로그인만 | 로그인 회원 + 비밀번호 `WithdrawalService.java:72-77` | — | 비밀번호 틀림 횟수 제한 없음 (02-5) |
| 79 | GET | /api/users/me | UserController:42 | 예 | 로그인만 | 로그인 회원 `UserServiceImpl.java:39-55` | — | — |
| 80 | PATCH | /api/users/me | UserController:48 | 예 | 로그인만 | 로그인 회원 `UserServiceImpl.java:63-85` | — | 확인 포인트: 이메일(로그인 아이디) 변경에 확인 절차 없음 |
| 81 | GET | /api/users/{userId}/ratings/summary | RatingController:65 | 예 | 로그인만 `SC:101` | 없음 (아무 userId) `RatingServiceImpl.java:82-88` | userId | 확인 포인트: 화면 호출 0건, 응답에 평가자 · 대상 이름 + 한 줄 평 (02-7) |
| 82 | GET | /api/vehicles/me | VehicleController:35 | 예 | DRIVER `SC:80` | 쿼리 조건 내 명의 + 나에게 배정 `VehicleRepository.java:25-32` | — | — |
| 83 | PATCH | /api/vehicles/{vehicleId}/details | VehicleController:56 | 예 | DRIVER | 잠금 조회 + `isMine` (404 / 403) `VehicleServiceImpl.java:136-141` `:229-236` | vehicleId | 확인 포인트: 승인된 차도 리프트 값을 바꿀 수 있음 (02-3) |
| 84 | PATCH | /api/vehicles/{vehicleId}/status | VehicleController:63 | 예 | DRIVER | `findById` + `isMine` (404 / 403) `VehicleServiceImpl.java:125-131` | vehicleId | 확인 포인트: 진행 중 배차 여부를 보지 않음 |
| 85 | POST | /api/vehicles/{vehicleId}/verify | VehicleController:49 | 예 | DRIVER + 승인 기사 `VehicleServiceImpl.java:107` | 잠금 + `isMine` `:108-112` | vehicleId | — |
| 86 | POST | /api/vehicles | VehicleController:41 | 예 | DRIVER + 승인 기사 `VehicleServiceImpl.java:66` | 같은 번호 미승인 차는 명의 규칙 통과 시 인수 `:70-100` | body plateNumber | — |
| 87 | POST | /api/verifications/company | VerificationController:67 | 예 | COMPANY `SC:75` | 내 ACTIVE 소속 회사 `CompanyVerificationServiceImpl.java:45-57` | — | 횟수 제한 없음 (02-5) |
| 88 | POST | /api/verifications/driver | VerificationController:60 | 예 | DRIVER `SC:74` | 로그인 회원의 기사 행 잠금 `DriverVerificationServiceImpl.java:58` | — | 횟수 제한 없음, 실패마다 신청서 1행 저장 `:116` |
| 89 | GET | /api/verifications/me | VerificationController:54 | 예 | 로그인만 | 로그인 회원 `MyVerificationServiceImpl.java:44-53` | — | — |
| 90 | POST | /api/verifications/phone/confirm | VerificationController:46 | 예 | 로그인만 | 서버 메모리 키 = 회원 번호 `PhoneVerificationServiceImpl.java:66-99` | body phone, code | — |
| 91 | POST | /api/verifications/phone/request | VerificationController:39 | 예 | 로그인만 | 로그인 회원 + 저장된 번호와 같아야 함 `PhoneVerificationServiceImpl.java:46-63` `:105-111` | body phone | → 설계 1-4 (번호가 응답에 실림) |

**표 밖 경로**
- `/uploads/**` 정적 파일: `BE/config/WebConfig.java:17-19` → 설계 1-1.
- 화면에서 부르지 않는 API (프런트 `src/api/*` · `src/pages` · `src/components` 에 호출 0건): `/api/blocks` 3개, `/api/users/{userId}/ratings/summary`, `/api/admin/recurring/generate`. `updateRecurring` · `verifyVehicle` 은 `src/api` 에 정의만 있음 (`frontend/src/api/recurringApi.js:8`, `vehicleApi.js:7`).

---

## 02-2. 인증 · 세션

이미 설계 1-2 · 1-4 에 있는 것(필터가 요청마다 상태 · 토큰 버전을 봄, 정지 시 모든 API 401, 관리자 판정이 토큰 글자, 토큰 키 기본값, Secure 조건)은 되풀이하지 않음.

**필터 순서 · 토큰 위치**

| 항목 | 사실 | 근거 |
|---|---|---|
| 필터 위치 | `new JwtAuthFilter(...)` 를 `UsernamePasswordAuthenticationFilter` 앞에 추가 (빈으로 등록하지 않음) | `SC:108-109` |
| `/api/auth/**` | 필터가 아예 건너뜀 | `BE/common/security/JwtAuthFilter.java:81-84` |
| 토큰 위치 | `Authorization: Bearer` 헤더가 있으면 그것, 없으면 쿠키 | `JwtAuthFilter.java:46-48` |
| 토큰이 없을 때 | 그냥 통과 → 보호 경로는 `SC` 의 401 JSON | `JwtAuthFilter.java:49-52`, `SC:104` |
| 잘못된 · 만료 토큰 | 401 JSON + (쿠키에서 왔으면) 쿠키 삭제 | `JwtAuthFilter.java:55-63` `:93-102` |
| 세션 | STATELESS, 폼 로그인 · HTTP Basic 끔 | `SC:63-65` |
| 토큰 내용 | sub(회원 번호) · email · userType · ver · iat · exp | `BE/common/security/JwtProvider.java:39-46` |
| 유효 시간 | 120분, 갱신 토큰 없음 | `설정:37`, `JwtProvider.java:45` |
| `ver` 없는 토큰 | 거절 | `JwtProvider.java:54-56` |

**쿠키 속성** (`BE/common/security/AuthCookie.java`)

| 속성 | 값 | 근거 |
|---|---|---|
| 이름 | `access_token` | `:22` |
| HttpOnly | 켬 | `:56` |
| SameSite | `Lax` | `:58` |
| Path | `/api` | `:59` |
| Max-Age | `access-token-minutes × 60` = 7200초 | `:26-27`, `설정:37` |
| Secure | 요청이 https 일 때만 (→ 설계 1-4) | `:57` |
| 삭제 | 같은 이름 · 경로, Max-Age=0 | `:36-38` |

**XSRF**

| 항목 | 사실 | 근거 |
|---|---|---|
| 방식 | `csrf.spa()` (XSRF-TOKEN 쿠키 → X-XSRF-TOKEN 헤더) | `SC:62` |
| 검사 대상 | GET·HEAD·OPTIONS·TRACE 가 아니고, `/api/auth/` 가 아니고, Bearer 헤더가 없고, `access_token` 쿠키가 있는 요청만 | `SC:120-129` |
| 검사 제외 | `/api/auth/**` 전체 (로그인 · 가입 · 재설정), 쿠키 없는 `POST /api/requests/estimate` | `SC:121` `:127-128` |
| XSRF 쿠키 속성 | 코드에서 따로 정하지 않음 (기본값) | `SC:62` |
| 화면 쪽 | `withCredentials: true`, `withXSRFToken: true` | `frontend/src/api/axios.js:15-16` |
| 실패 응답 | 403 + "요청을 확인하지 못했습니다…" | `SC:43` `:105-106` |

확인 포인트: `/api/auth/login` 이 CSRF 검사 대상이 아님 (`SC:121`).

**token_version 사용처**: 발급 `AuthServiceImpl.java:143-144`, `UserServiceImpl.java:119-120` / 비교 `JwtAuthFilter.java:70-73` / 증가 → 설계 1-2.

**계정 · 인증 상태를 보는 곳 / 안 보는 곳**

| 값 | 보는 곳 | 근거 |
|---|---|---|
| `users.status` ACTIVE | 요청 필터 | `JwtAuthFilter.java:65-69` |
| | 로그인 (비밀번호 확인 뒤) | `AuthServiceImpl.java:138-140` |
| | 비밀번호 재설정 요청 · 확인 (`User::isActive` 필터) | `PasswordResetService.java:54` `:92` |
| | 정기 자동 생성 · 우선 기사 제안 · 우선 기사 지정 | `RecurringEligibility.java:19`, `RecurringOfferService.java:61`, `RecurringService.java:158` |
| `users.status` | **안 보는 곳**: 차단 대상 (`UserBlockService.java:46-47`), 평가 요약 대상 (`RatingServiceImpl.java:82-88`), 지원 · 선정 · 수락 조건 (`EligibilityService.java:64-104`, → 설계 1-2) | |
| `drivers.verification_status` | APPROVED 여부만 (`Driver.isApproved`), SUSPENDED 는 화면용 상태로만 변환 | `BE/user/entity/Driver.java:123-125`, `MyVerificationServiceImpl.java:61-66` |
| `companies.verification_status` | APPROVED 여부만 (요청 등록 · 소속 관리 · 정기) | `ShipmentServiceImpl.java:137-143`, `CompanyMemberService.java:64-66`, `RecurringEligibility.java:26-29` |
| `companies.status` (ACTIVE · SUSPENDED · CLOSED) | 운송 수행 사업체만 (차량 검사) | `EligibilityService.java:146-149` |
| `companies.status` | **안 보는 곳**: 화주 회사 요청 등록 (`ShipmentServiceImpl.java:131-143`), 회사 인증 (`CompanyVerificationServiceImpl.java:43-104`) | |
| `vehicles.verification_status` | APPROVED 여부만 | `BE/vehicle/entity/Vehicle.java:162-164`, `EligibilityService.java:126` |
| SUSPENDED 로 바꾸는 코드 | 0건 (`SUSPENDED` 사용처 grep: enum · 화면 변환 · 가상 기관 데이터뿐) | → 설계 1-2 |

**그 밖의 사실**
- 로그인: 가입 안 된 이메일이면 BCrypt 비교를 하지 않음 (`findByEmailIgnoreCase(...).filter(matches)`) `AuthServiceImpl.java:127-129`. 확인 포인트: 있는 이메일 / 없는 이메일의 응답 시간 차이.
- 가입 3종은 이메일이 있으면 409 "이미 가입된 이메일입니다." `AuthServiceImpl.java:188-190` (중복 확인 API 와 같은 정보, → 설계 1-5).
- 역할 변경(관리자 지정 등)은 토큰을 다시 받기 전까지 반영 안 됨 (`userType` 이 토큰에 고정) `JwtProvider.java:42`, `JwtAuthFilter.java:75`.
- 화면의 역할 분기는 redux 의 `user.userType` (서버 `/api/users/me` 응답에서만 채움) `frontend/src/components/layout/ProtectedRoute.jsx:16`, `frontend/src/store/userSlice.js:35-42`.
- 화면 401 처리: `/login?expired=1` 로 이동 `frontend/src/api/axios.js:20-32`.

---

## 02-3. 클라이언트 값을 그대로 믿는 곳 (거리 · 좌표 · 운임 공식 제외 — 설계 1-3)

| 값 | 어디서 받음 | 어디에 영향 | 서버 검사 | 근거 |
|---|---|---|---|---|
| `EstimateRequest` 전체 (distanceKm · requiredTonnage · stopCount · urgent …) | `POST /api/requests/estimate` (로그인 없음) | 응답 금액만 (저장 안 함) | `@Valid` 없음, DTO 에 검사 주석 0개 | `ShipmentController.java:40-42`, `EstimateRequest.java:15-25` |
| 위 값의 계산 | | `int` 로 계산: `multiply(...).intValue()`, `STOP_EXTRA * stopCount`, 합계 `int` | 음수 stopCount 만 0 으로 | `FeeCalculator.java:81-89` `:100-105` |
| 확인 포인트: 큰 distanceKm · stopCount 일 때 `int` 범위 (`FeeCalculator.java:104`, `:82`) | | | | |
| `urgent` | 요청 등록 body | 운임 +20% (긴급) | 없음 (화주 선택) | `ShipmentCreateRequest.java:169`, `FeeCalculator.java:84-86` |
| `vehicleCount` (1~100) | 요청 등록 body | 한 트랜잭션에 요청 행 N개, 행마다 같은 운임 | `@Min(1) @Max(100)` | `ShipmentCreateRequest.java:146-149`, `ShipmentServiceImpl.java:163-170` |
| `cargoItems[].weightKg · quantity · unloads` | 요청 등록 body | 최대 동시 적재량 · 톤수 검사 · 저장 | 형식 · 합계 범위 · 순서 검사 | `ShipmentCargoItemRequest.java:19-37`, `ShipmentServiceImpl.java:297-435` |
| `pickupLocationId` · `deliveryLocationId` | 요청 등록 body | 그대로 저장 (DB 외래키만) | 소유 확인 없음, 주소록 저장소 · API 자체가 없음 | `ShipmentCreateRequest.java:47` `:78`, `ShipmentServiceImpl.java:188` `:199`, `BE/location/entity/SavedLocation.java:31`, `db/화물_ver18.sql:1102` |
| ↳ DB 설계 문구 | "회사 주소록은 해당 회사 권한, 개인 주소록은 소유자 권한을 서버에서 검사한다." | | | `db/화물_ver18.dbml:655` |
| 담당자 이름 · 연락처 · 메모 · notes · cargoDescription | 요청 등록 body | 저장 → 기사에게 노출 (메모 · notes 는 공개 목록에도) | 연락처는 `@NotBlank` 만 (형식 · 길이 없음, DB 20자), 메모 · cargoDescription 길이 검사 없음, notes ≤2000 | `ShipmentCreateRequest.java:69-75` `:100-106` `:121` `:183-184`, `ShipmentSummary.java:52-54` |
| `cargoVolumeM3` | 요청 등록 body | 저장 (차량별로 나눔) | 없음 | `ShipmentCreateRequest.java:131`, `ShipmentServiceImpl.java:215-217` |
| `operations[].weightKg · quantity` | 지점 완료 body (기사) | `shipment_cargo_operations` 저장 | 항목 · 종류가 계획과 같아야 함, 양이 다르면 메모만 필수, `@Positive` | `VisitCompleteRequest.java:23-28`, `TripServiceImpl.java:267-295` `:228-231` |
| ↳ DB 설계 문구 | "서버는 실제 작업이 … 수량/무게와 선적/하역 잔량이 맞는지 확인한다." | | | `db/화물_ver18.dbml:1123` |
| `receiverName` · `memo` | 지점 완료 body | 저장 + 화주 알림 본문에 들어감 | 길이(100 · 1000) | `VisitCompleteRequest.java:19-20`, `TripServiceImpl.java:241-255` |
| `hasLift` · 적재함 크기 | 차량 등록 · 수정 body | `requiresLift` 요청의 지원 · 선정 조건 | 크기 범위만; 기관(가상) 확인 대상 아님; 승인된 차도 수정 가능 | `VehicleCreateRequest.java:30-43`, `VehicleServiceImpl.java:136-145`, `Vehicle.java:182-184`, `MockVerifiers.java:192-208` |
| 차량 `status` | 상태 변경 body | 지원 · 선정 조건 (`AVAILABLE`) | enum 만; 진행 중 배차 확인 없음 | `VehicleServiceImpl.java:125-132`, `Vehicle.java:176-178` |
| `vehicleId` (지원 · 선정 · 직접 배차) | body | 배차할 차 | 그 기사의 쓸 수 있는 차 목록 안에서만 | `EligibilityService.java:123-140` |
| `driverId` (직접 배차) | body | 배차할 기사 | 그 회사 ACTIVE · DRIVER 소속만 | `CompanyDispatchRepository.java:57-63` |
| `preferredDriverId` (정기) | body | 그 기사에게 24시간 우선 제안 (그동안 공개 목록에서 빠짐) | 승인 + 계정 ACTIVE 만 (화주와의 관계 · 기사 동의 없음) | `RecurringService.java:153-162`, `RecurringOfferService.java:31-40` |
| `templateShipmentId` (정기) | body | 그 요청을 복사해 매일 생성 | 보낸 사람 확인, 인증 확인; 원본 상태는 안 봄 | `RecurringService.java:48-56` |
| `openDate` · `representativeName` (회사 인증) | body | 검증 전에 회사 행에 저장 (실패해도 남음) | `@NotNull`, `@Size(100)` | `CompanyVerificationRequest.java:12-17`, `CompanyVerificationServiceImpl.java:72`, `BE/user/entity/Company.java:138-143` |
| `email` (내 정보 수정) | body | 로그인 아이디 변경 | 형식 · 중복 · 예약 주소만, 확인 메일 없음 | `UserServiceImpl.java:67-75` |
| `userId` (차단) | body | 차단 행 저장 · 목록 숨김 | 존재 · 본인 아님만 | `UserBlockService.java:41-56` |
| `fareAmount` (관리자) | body | 정산 금액 · 지급액 | ≥0 만, 처리자 기록 없음 (→ 설계 1-2) | `FareChangeRequest.java:10`, `Settlement.java:149-156` |
| `date` (관리자 정기 생성) | query | 그 날짜 회차 생성 | 날짜 형식만 | `AdminRecurringController.java:27-32` |

---

## 02-4. 입력 검증 · 오류 응답

**전역 처리기**: `BE/common/exception/GlobalExceptionHandler.java` 하나 (`@RestControllerAdvice` `:26`). 응답 모양은 늘 `{success:false, data:null, message}` (`BE/common/response/ApiResponse.java:28-36`).

| 예외 | 상태 | 응답 message | 로그 | 근거 |
|---|---|---|---|---|
| `BusinessException` | 지정값 | 서비스 문구 그대로 | 없음 | `:29-32` |
| `MethodArgumentNotValidException` | 400 | 첫 필드 오류 문구 | 없음 | `:34-41` |
| `HttpMessageNotReadableException` | 400 | 고정 문구 | 없음 | `:43-46` |
| `HttpRequestMethodNotSupportedException` | 405 | 보낸 method + 가능한 method 목록 | 없음 | `:49-54` |
| `HttpMediaTypeNotSupportedException` | 415 | 고정 문구 | 없음 | `:57-61` |
| `MethodArgumentTypeMismatchException` | 400 | 파라미터 이름 포함 | 없음 | `:63-66` |
| `NoResourceFoundException` | 404 | 고정 | 없음 | `:68-71` |
| `NoSuchElementException` | 404 | 고정 | 없음 | `:73-76` |
| `AccessDeniedException` | 403 | 고정 | 없음 | `:78-81` |
| `PessimisticLockingFailureException` | 409 | 고정 | 없음 | `:83-86` |
| `DataIntegrityViolationException` | 23505 → 409, 그 밖 → 400 | 고정 | warn(제약 이름) / error(예외 포함) | `:94-104` |
| `Exception` (나머지 전부) | 500 | "서버 오류가 발생했습니다." | error(스택 포함) | `:143-147` |
| 보안 필터 401 · 403 | 401 / 403 | 고정 | 없음 | `SC:103-106`, `JwtAuthFilter.java:93-102` |

**사실**
- 스택 · 예외 메시지는 응답에 넣지 않음 (500 은 고정 문구) `:143-147`. `server.error.*` 설정은 `설정` 에 없음.
- 따로 처리하지 않아 500 으로 가는 예외 예: `MissingServletRequestParameterException` (예: `GET /api/auth/check-email` 에 `email` 없음 `AuthController.java:85`), 업로드 크기 초과 (→ 설계 1-1), 엔티티의 `IllegalStateException` (`ShipmentApplication.java:158-162`, `StatusHistoryService.java:70-75`, `Driver.java:109-112`, `DriverVerificationServiceImpl.java:187`), `NotificationService.send` 의 `IllegalArgumentException` `:37-39`. 확인 포인트: 이 경로들의 실제 응답 코드.
- 확인 포인트: 길이 초과(varchar) 같은 DB 오류가 `DataIntegrityViolationException` 으로 오는지 (오면 400) — 등록 DTO 에 길이 검사가 없는 칸 다수 (02-3).
- 사용자 입력 · 저장값이 400 메시지에 실리는 곳: `SettlementServiceImpl.java:146` (status 원문), `PhoneVerificationServiceImpl.java:108-109` (저장된 내 연락처), 상태 이름이 실리는 곳 `Shipment.java:491-496`, `ShipmentAssignment.java:260-264`.
- `@Valid` 가 없는 body: `POST /api/requests/estimate` `ShipmentController.java:41`, 지원 `ApplicationController.java:36`, 선정 · 거절 `ApplicationReviewController.java:47` `:56`, 기사 거절 · 취소 `AssignmentDecisionController.java:51` `:63`, 직접 배차 · 회사 취소 `DirectAssignmentController.java:42` `:62` (사유는 서비스에서 500자 검사 `ApplicationReviewServiceImpl.java:224-233`, `AssignmentDecisionServiceImpl.java:328-337`).
- 같은 대상인데 없음 / 남의 것에 따라 404 / 403 이 갈리는 곳: 02-1 표 16-18 · 43 · 72 · 83-84 등. 404 로 묶는 곳: 지원 철회 `ShipmentApplicationRepository.java:64-67`, 배차 수락 · 거절 `AssignmentDecisionServiceImpl.java:287-290`, 공개 상세 `AcceptServiceImpl.java:121-123`, 소속 승인 `CompanyMemberService.java:71-75`.
- 화면은 서버 `message` 를 그대로 보여 줌 `frontend/src/api/axios.js:35-36`.

---

## 02-5. 남용 방지 (설계 1-5 에 없는 것만)

설계 1-5 에 있음: 로그인 · 비밀번호 재설정 · 본인인증 문자 · 가입 · 이메일 중복 확인 · 견적 · 공통 한계.

| 대상 | 지금 | 근거 |
|---|---|---|
| 본인인증 요청 전 단계 | 저장된 번호 비교 · 가상 기관 이름 조회 · 이름 비교가 제한기(`acquireRequest`)보다 먼저 → 이 단계 실패는 횟수에 안 들어감 (주석: "번호 오타 · 명의자 다름은 횟수 · 60초 대기에 넣지 않음") | `PhoneVerificationServiceImpl.java:48-59` |
| 기사 인증 신청 | 제한 없음. 실패할 때마다 거절 신청서 1행 저장 | `DriverVerificationServiceImpl.java:56-135` (`:116`) |
| 회사 사업자 인증 | 제한 없음. 실패해도 입력값 · 거절 사유 저장 | `CompanyVerificationServiceImpl.java:72` `:80-83` |
| 비밀번호 변경 (현재 비밀번호 확인) | 제한 없음 | `UserServiceImpl.java:107-112` |
| 탈퇴 (비밀번호 확인) | 제한 없음 | `WithdrawalService.java:72-77` |
| 지원 | 같은 요청 행 · 같은 기사 누적 10건까지 | `ApplicationServiceImpl.java:59` `:106-109` |
| 직접 배차 · 선정 · 거절 · 차단 · 알림 · 정기 규칙 만들기 · 예외 등록 | 횟수 제한 없음 | 각 서비스 (02-1 표) |
| 정기 규칙 만들기 · 수정 · 다시 시작 | 저장 뒤 그 규칙의 4일치 생성을 바로 실행 (설정 `app.recurring.generate-on-change` 기본 true) | `RecurringController.java:87-99`, `RecurringSettings.java:16` |
| 정기 날짜 예외 | 규칙 · 날짜당 1건, 오늘 ~ 366일 | `RecurringExceptionService.java:61-71` |
| 평가 | 배차 · 방향당 1번 | `RatingServiceImpl.java:97-100`, `db/화물_ver18.sql:742` |
| 차단 | 상대별 진행 중 1건 | `UserBlockService.java:48-51`, `db/화물_ver18.sql:1196` |
| 메모리 기록 크기 | 1만 건 넘으면 지난 것 정리 (로그인 · 인증번호 · 재설정) | `LoginAttemptLimiter.java:23` `:58-60`, `PhoneCodeLimiter.java:29` `:80-82`, `PasswordResetService.java:35` `:61-63` |
| IP 기준 · 프록시 뒤 IP | 코드 없음; `server.forward-headers-strategy` 기본 none | `설정:46` |

---

## 02-6. 설정

**CORS 두 곳** (어느 쪽이 적용되는지는 실행해 보지 않아 확인 못 함 — 설계 1-4 와 같음)

| | 보안 설정 | 웹 설정 |
|---|---|---|
| 등록 | `http.cors(cors -> cors.configurationSource(corsConfigurationSource()))` `SC:59` + 같은 이름의 `@Bean` `SC:131-142` | `WebMvcConfigurer.addCorsMappings` `BE/config/WebConfig.java:10-14` |
| 주소 | `app.cors.allowed-origins` (환경변수 `CORS_ORIGINS`, 기본 `http://localhost:5173`), 쉼표 구분 | `http://localhost:5173` 고정 |
| method | GET POST PUT PATCH DELETE OPTIONS | GET POST PUT DELETE PATCH |
| 헤더 | Authorization, Content-Type, Cache-Control, X-XSRF-TOKEN | 지정 없음 (기본) |
| 쿠키 | `allowCredentials(true)` | 지정 없음 |
| 경로 | `/**` | `/**` |
| 근거 | `SC:134-140`, `설정:40` | `WebConfig.java:11-13` |

- 프리플라이트 `OPTIONS /**` 는 로그인 없이 `SC:68`.
- 화면은 다른 포트로 쿠키를 붙여 보냄 (`withCredentials`) `frontend/src/api/axios.js:5` `:15`.

**multipart · 업로드**: → 설계 1-1 (`설정:19-21` `:24`). 파일을 받는 코드 0건.

**설계 1-4 에 없는 설정**

| 키 | 값 | 근거 |
|---|---|---|
| `spring.datasource.url` | 기본값 있음: Supabase pooler 호스트 · 포트 5432 (값 있음, 사용자 · 비밀번호는 가림) | `설정:7-9` |
| `spring.jpa.hibernate.ddl-auto` | `validate` | `설정:14` |
| `spring.jpa.open-in-view` | `false` | `설정:31` |
| `spring.datasource.hikari.maximum-pool-size` | `2` | `설정:27` |
| `app.jwt.access-token-minutes` | `120` | `설정:37` |
| `app.settlement.commission-rate` | `0.10` (서버가 시작할 때 0~1 검사) | `설정:50`, `SettlementServiceImpl.java:53-55` |
| 스케줄러 켜기 · 주기 | `app.assignment.scheduler-enabled` · `app.assignment.expire-cron` · `app.recurring.scheduler-enabled` · `app.recurring.cron` · `app.recurring.offer-cron` · `app.recurring.generate-on-change` — 파일에 없음, 코드 기본값 사용 | `AssignmentExpiryScheduler.java:18` `:24`, `RecurringScheduler.java:18` `:26` `:32`, `RecurringSettings.java:16` |
| `server.error.*` · `logging.*` | 없음 | `설정` 전체 50줄 |
| 액추에이터 | 의존성 없음 | `backend/build.gradle:20-44` |
| devtools | `developmentOnly` | `backend/build.gradle:34` |
| 가상 기관 데이터 | `resources/mock/registry.json` 을 시작할 때 읽음 | `BE/verification/registry/MockRegistry.java:35` `:112-120` |
| 화면 환경변수 | `VITE_API_URL` (기본 `http://localhost:8080`), `VITE_KAKAO_MAP_APP_KEY` (화면 번들에 들어가는 키) | `frontend/src/api/axios.js:5`, `frontend/src/pages/company/RequestCreatePage.jsx:82` |
| 화면 빌드 설정 | 플러그인 2개 · 포트 5173 만 (프록시 · 빌드 옵션 없음) | `frontend/vite.config.js:5-8` |

---

## 02-7. 개인정보가 나가는 응답

| 응답 (DTO) | 담긴 개인정보 | 받는 사람 | 어느 상태에서 | 근거 |
|---|---|---|---|---|
| `UserResponse` | 이메일 · 이름 · 연락처, 회사 사업자번호 · 대표자 · 회사 연락처 · 주소, 기사 면허번호 · 유효기간 | 본인 | 항상 | `BE/user/dto/UserResponse.java:15-53` |
| `LoginResponse` | 이메일 · 이름 | 본인 | 로그인 · 비밀번호 변경 | `LoginResponse.java:9` |
| `MyVerificationResponse` prefill | 연락처 · 면허번호 · 자격번호 · 입력한 사업자번호 · 운송사 번호 | 본인 | 항상 | `MyVerificationResponse.java:47-54`, `MyVerificationServiceImpl.java:81-86` |
| `PhoneCodeResponse` | 인증번호 → 설계 1-4 | 본인 | | `PhoneCodeResponse.java:7` |
| `PhoneConfirmResponse` | 명의자 이름 | 본인 | | `PhoneConfirmResponse.java:4` |
| `CompanyMemberResponse` | 기사 이름 · 이메일 · 연락처 | 회사 ADMIN | `?status` 로 PENDING · ACTIVE · REJECTED · LEFT 모두 | `CompanyMemberResponse.java:10-18`, `CompanyMemberService.java:82-91` |
| `ShipmentDetailResponse.AssignmentInfo` | 기사 이름 · **연락처** · 차량 번호 | 요청 보낸 사람 | 거절 · 취소가 아닌 배차면 **PENDING(기사 수락 전) 포함** | `ShipmentDetailResponse.java:60-72`, `ShipmentServiceImpl.java:474-477`, `ShipmentAssignment.java:49-50` |
| `ShipmentDetailResponse` | 상 · 하차 · 경유지 담당자 이름 · 연락처 | 요청 보낸 사람 | 항상 | `ShipmentDetailResponse.java:23-26` `:41-46` |
| `AssignmentResponse` | 상 · 하차 담당자 이름 · **연락처** | 배차된 기사 | **PENDING 포함** (`GET /api/assignments/pending`), 내역 `ALL` · `CANCELLED` 에서 **거절 · 취소된 배차 포함** | `AssignmentResponse.java:29-32` `:43-44`, `PendingAssignmentItem.java:18-21`, `AssignmentServiceImpl.java:50-58` |
| `VisitItem` | 지점 주소 · 좌표 · 담당자 이름 · 연락처 · 인수자 이름 | 배차 기사 / 요청 보낸 사람 | 출발 뒤 | `VisitItem.java:25-35`, `TripServiceImpl.java:427-453` |
| `ShipmentSummary` (공개 목록 · 공개 상세) | 상세 주소 · 상하차 메모 · notes · 회사명 (담당자 연락처는 없음) | 모든 기사 | REQUESTED | `ShipmentSummary.java:16-20` `:26-33` `:52-57`, `AcceptServiceImpl.java:102-107` |
| 확인 포인트: 메모 · notes 자유 입력에 연락처가 들어갈 수 있음 (`ShipmentCreateRequest.java:75` `:106` `:183-184`) | | | | |
| `OpenShipmentDetail.PublicStop` | 경유지 주소 (담당자 없음) | 기사 | 공개 또는 내 배차 | `OpenShipmentDetail.java:32-38` |
| `ApplicantItem` | 기사 이름 · 평점 (연락처 없음) | 보낸 사람 + 그 회사 ACTIVE 소속 누구나 | 모든 지원서 상태 | `ApplicantItem.java:20`, `ReviewSupport.java:74-77` |
| `AssignableDriverItem` | 소속 기사 이름 | 회사 ADMIN · DISPATCHER | | `AssignableDriverItem.java:10-14` |
| `DirectAssignResponse` | 기사 이름 | 직접 배차한 담당자 | | `DirectAssignResponse.java:13` |
| `BlockResponse` | 차단한 상대 이름 | 본인 | | `BlockResponse.java:8-12` |
| `RatingSummary` / `RatingItem` | 평가자 이름 · 대상 이름 · 한 줄 평 (최근 5개) | **로그인한 누구나, 아무 userId** | | `RatingController.java:65-68`, `RatingItem.java:9-15`, `RatingServiceImpl.java:82-88` |
| `RatingStatus` | 상대 이름 | 당사자 | | `RatingStatus.java:7` |
| `RecurringResponse` | 우선 기사 이름 | 규칙 만든 사람 | | `RecurringResponse.java:17` `:28` |
| `SettlementResponse` | 기사 이름 · 지급 사업체명 | 관리자 / 기사 본인 | | `SettlementResponse.java:19-20` `:39-40` |
| 알림 본문 | 기사 이름, 인수자 이름, 거절 · 취소 사유 | 화주 / 기사 | 상태 변경 때 | `ApplicationServiceImpl.java:116-119`, `TripServiceImpl.java:241-255` `:482-486`, `AssignmentDecisionServiceImpl.java:134-138` |
| 서버 로그 | 재설정 인증번호 + 가린 번호 → 설계 1-4; SQL 문장 출력 `show-sql=true` | | | `PasswordResetService.java:65` `:108-111`, `설정:15-16` |
| 탈퇴 뒤 | `users` 만 익명화. `drivers` 의 면허 · 자격번호, `driver_applications` 입력 원문, 요청의 담당자 연락처는 그대로 | | | `User.java:131-140`, `WithdrawalService.java:88-108` |
| 확인 포인트: 탈퇴 기사의 `drivers.license_number` 등 보관 (`Driver.java:51` `:57`) | | | | |

---

## 02-8. 의존성

**백엔드** (`backend/build.gradle`, Gradle wrapper 9.8.2 `backend/gradle/wrapper/gradle-wrapper.properties`)

| 라이브러리 | 버전 | 근거 | 알려진 취약점 (웹 검색) |
|---|---|---|---|
| Spring Boot (plugin) | 4.1.2 | `:3` | 4.1.x 대상 공식 공지는 못 찾음. 2차 출처 1건: Spring Boot 4.1.1 · 4.0.8 이 Tomcat 11.0.24 를 포함하고 CVE-2026-86350(HTTP/2 헤더, CVSS 9.1, 11.0.22~11.0.25)에 해당한다고 씀. 4.1.2 가 관리하는 Tomcat 버전은 **확인 필요** ([levelup.gitconnected.com](https://levelup.gitconnected.com/spring-boot-4-tomcat-cve-2026-86350-52407836505e), 본 날짜 2026-11-17). CVE-2026-40976 은 4.0.0~4.0.5 대상 ([tenable](https://www.tenable.com/cve/CVE-2026-40976), 2026-11-17) |
| io.spring.dependency-management | 1.1.7 | `:4` | 확인 필요 (검색 안 함) |
| spring-boot-starter-security (Spring Security) | Boot 관리 (실제 버전 확인 못 함) | `:23` | 7.0.0~7.0.4 대상 CVE-2026-22753 · 22754 (7.0.5 에서 수정), CVE-2026-41003 (XSS, 2026-06-09, 대상 버전 확인 못 함) ([spring.io CVE-2026-22754](https://spring.io/security/cve-2026-22754), [spring.io CVE-2026-41003](https://spring.io/security/cve-2026-41003), [herodevs](https://www.herodevs.com/blog-posts/spring-security-april-2026-7-cves-including-two-critical-authorization-bypasses), 본 날짜 2026-11-17). 이 프로젝트의 실제 버전과 맞춰 보기는 **확인 필요** |
| spring-boot-starter-webmvc · data-jpa · validation | Boot 관리 | `:21-24` | 확인 필요 |
| jjwt-api · impl · gson | 0.12.6 | `:27-29` | 0.12.6 대상 CVE 못 찾음. CVE-2024-31033 은 ≤0.12.5 (유지보수자 이의 제기) ([NVD](https://nvd.nist.gov/vuln/detail/CVE-2024-31033), [Snyk](https://security.snyk.io/package/maven/io.jsonwebtoken%3Ajjwt), 본 날짜 2026-11-17) |
| postgresql (JDBC) | Boot 관리 | `:31` | 확인 필요 (검색 안 함) |
| lombok | Boot 관리 | `:32-33` | 확인 필요 |
| spring-boot-devtools | developmentOnly | `:34` | 확인 필요 |
| embedded-postgres (테스트) | 2.2.2 / binaries 16.13.0 | `:39-40` | 확인 필요 |

**프런트** (`frontend/package.json` 범위 / `frontend/package-lock.json` 실제 설치 버전)

| 라이브러리 | package.json | lock | 알려진 취약점 (웹 검색) |
|---|---|---|---|
| axios | ^1.21.0 `:15` | 1.21.0 (`package-lock.json:1507`) | 2026년 공지들의 수정 버전이 1.13.5 ~ 1.16.0 범위 (CVE-2026-40175 · 44486 · 44487 · 44488 · 44495 · 25639). 1.21.0 은 그 수정 버전들보다 높음. 그 뒤 공지는 확인 필요 ([CSA SG 2026-04-16](https://www.csa.gov.sg/alerts-and-advisories/alerts/al-2026-037/), [GitLab advisory](https://advisories.gitlab.com/npm/axios/CVE-2026-44486/), 본 날짜 2026-11-17) |
| react-router-dom / react-router | ^7.18.5 `:21` | 7.18.5 (`:3091` `:3113`) | 2026년 공지 대부분 7.18.0 에서 수정 (CVE-2026-55685 · 53667 · 53663 · 22029 등). 여러 건이 Framework Mode · RSC 대상. 이 프로젝트는 `BrowserRouter` 사용 (`frontend/src/main.jsx:14`). CVE-2026-42211 수정 버전은 확인 필요 ([GitLab advisory](https://advisories.gitlab.com/npm/react-router/CVE-2026-42211/), [releases.sh 7.18.0](https://releases.sh/release/rel_RbQhuZVWYEawfyB7FmL4q-react-router-7-18-0-patches-five-vulnerabilities-dos-xss-open-redirect), 본 날짜 2026-11-17) |
| vite (dev) | ^8.3.5 `:33` | 8.3.5 (`:3370`) | 개발 서버 대상 CVE-2026-39363 · 39364 · 39365 (8.0.5 수정), CVE-2026-53571 (Windows, 8.0.16 수정). 8.3.5 는 그보다 높음 ([NVD CVE-2026-39364](https://nvd.nist.gov/vuln/detail/cve-2026-39364), [Mend CVE-2026-53571](https://www.mend.io/vulnerability-database/CVE-2026-53571), 본 날짜 2026-11-17) |
| react / react-dom | ^19.3.1 `:17` `:19` | 19.3.1 | 확인 필요 |
| @reduxjs/toolkit · react-redux | ^2.13.0 · ^9.3.1 | 2.13.0 | 확인 필요 |
| react-cookie · cookie | ^8.1.2 · ^2.0.1 | 8.1.2 · 2.0.1 | 확인 필요 (`cookie` 는 src 에서 직접 import 0건, `react-cookie` 는 `LoginPage.jsx:4` `:46`) |
| tailwindcss · @tailwindcss/vite | ^4.3.3 | 4.3.3 | 확인 필요 |
| eslint 등 dev | `:25-32` | — | 확인 필요 |
| 외부 스크립트 · 글꼴 | 카카오 지도 SDK (`dapi.kakao.com`), 우편번호 (`t1.kakaocdn.net`), 글꼴 CSS (`cdn.jsdelivr.net`, 버전 v1.0.3 고정) | `RequestCreatePage.jsx:87` `:118`, `frontend/index.html:8-9` | 확인 필요 (SRI 속성 없음) |

웹 검색 6회 사용 (모두 2026-11-17): Spring Boot 4.1 · jjwt 0.12.6 · axios 1.x · react-router 7 · Spring Security 7 · vite 8. 출처 대부분이 2차 집계 사이트라 공식 공지 대조는 확인 필요.

---

## 02-9. 읽은 파일

| 폴더 | 전체 | 끝까지 읽음 | 열어 봄 | 안 봄 |
|---|---|---|---|---|
| `backend/src/main/java/` | 277 | 277 | — | 0 |
| `backend/src/main/resources/` | `application.properties` + `mock/registry.json` + `policies/**` | `application.properties` (50줄) | — | `mock/registry.json` (가상 기관 데이터), `policies/**` (약관 원문) |
| `backend/` 빌드 | `build.gradle`, wrapper | `build.gradle` (48줄) | `gradle/wrapper/gradle-wrapper.properties` (distributionUrl 한 줄) | 테스트 소스 `backend/src/test/**` |
| `db/` | 4 파일 + 폴더 1 | `화물_ver18.dbml` (1223) · `화물_ver18.sql` (1196) · `왕복_테스트_마이그레이션.sql` (65) | — | `화물_ver18_seed.sql` (설계 1-2 · 1-4 에서 다룸), `최적화_경로_알고리즘/` |
| `frontend/` 루트 | | `package.json` · `vite.config.js` · `index.html` | `package-lock.json` (버전 줄만 grep) | 그 밖 |
| `frontend/src/` | | `App.jsx` · `main.jsx` · `api/*` 12개 · `components/layout/*` 5개 · `store/userSlice.js` | `store/index.js` (grep), `pages/**` · `components/**` (API 호출 · useEffect · 타이머 부분만, 03 문서 03-6 참고) | 그 밖 화면 코드 |
| `Claude outputs/3차_계획서/` | 3 | — | `01_추가기능.md` 1장 · 6장, `02_보안_설계.md` 1장, `03_최적화_B_경로.md` 1장 | 나머지 장 |
