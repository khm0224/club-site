# 🐿️ 다람쥐 물류 (squirrelLogistics)

> 물류회사(화주)와 화물 기사를 연결하는 **화물 운송 중개 플랫폼**
> 1조 · 팀 GPT · 2025.07 ~ 2025.09

물류회사는 출발지·경유지·도착지와 화물 정보를 입력해 예상 요금을 확인하고, 선결제 후 운송을 요청합니다.
기사는 공개된 요청을 골라 수락하거나, 자신에게 지명된 요청에 응답합니다.
운송이 끝나면 실제 이동 경로로 요금을 다시 계산해 **차액을 2차 결제 또는 환불**로 정산합니다.

---

## 목차

1. [팀 구성](#1-팀-구성)
2. [기술 스택](#2-기술-스택)
3. [실행 방법](#3-실행-방법)
4. [폴더 구조](#4-폴더-구조)
5. [시스템 구조 한눈에 보기](#5-시스템-구조-한눈에-보기)
6. [핵심 데이터 모델](#6-핵심-데이터-모델)
7. [상태값 정리](#7-상태값-정리)
8. [배송 한 건의 흐름 (상세)](#8-배송-한-건의-흐름-상세)
9. [공통 기능 동작 방식](#9-공통-기능-동작-방식)
10. [화면(라우트) 목록](#10-화면라우트-목록)
11. [API 목록](#11-api-목록)
12. [알려진 이슈와 개선 과제](#12-알려진-이슈와-개선-과제)
13. [협업 규칙](#13-협업-규칙)

---

## 1. 팀 구성

| 이름 | 담당 |
|---|---|
| 김도경 (조장) | 결제(1·2차, 환불), 영수증·거래명세서, 기사 리뷰, 이용 기록 |
| 고은설 | 기사 운송 요청 목록·수락, 지명 요청, 운송 진행·위치 추적, 일정 캘린더, 자동 정리 로직 |
| 임수현 | 기사 회원정보·차량 관리, 운송 완료 기록, 긴급 신고 |
| 정윤진 | 물류회사 회원정보·본인인증·비밀번호 재설정, 기사 검색, 배송 조회 |
| 이준원 | 회원가입, 일반·카카오·구글 로그인 |
| 장수정 | 관리자 페이지 (공지·FAQ·문의·약관·관리 화면) |

> 담당은 요구사항 정의서 기준입니다.

---

## 2. 기술 스택

| 구분 | 사용 기술 |
|---|---|
| Backend | Java 21, Spring Boot 3.5.4, Spring Data JPA, Spring Security + JWT(jjwt 0.11.5), WebSocket(STOMP + SockJS), WebFlux(WebClient), ModelMapper, AOP |
| Database | MySQL (Aiven 클라우드) |
| Frontend | React 19 (Create React App), React Router 7, Redux Toolkit, MUI 7, Tailwind, axios, react-big-calendar, @stomp/stompjs |
| 외부 API | 카카오 로컬(주소→좌표), 카카오 모빌리티(경로), 카카오맵 JS, 카카오·구글 로그인, 아임포트(PortOne) 결제, 다음 우편번호 |
| 협업 | GitHub, Sourcetree, Jira |

---

## 3. 실행 방법

### 3-1. 백엔드

```bash
cd backend/squirrelLogistics
./gradlew bootRun        # Windows: gradlew.bat bootRun
```

`src/main/resources/application.properties`에 아래 값이 **모두** 있어야 서버가 뜹니다.
값이 하나라도 빠지면 `Could not resolve placeholder` 오류로 실행되지 않습니다.

```properties
# DB
spring.datasource.url=jdbc:mysql://<host>:<port>/<db>?useSSL=true&serverTimezone=UTC
spring.datasource.username=<user>
spring.datasource.password=<password>
spring.jpa.hibernate.ddl-auto=update

# 카카오
kakao.rest-key=<카카오 REST API 키>
kakao.redirect-uri=http://localhost:8080/oauth/kakao/callback
kakao.client-secret=            # 선택

# 구글
oauth.google.client-id=<구글 OAuth 클라이언트 ID>

# 아임포트(PortOne)
portone.impKey=<키>
portone.secret=<시크릿>
portone.channelKey=<채널 키>
portone.storeId=<상점 ID>
portone.tosspay.impKey=<토스페이용 키>
portone.tosspay.secret=<토스페이용 시크릿>
```

> ⚠️ 이 파일은 **절대 커밋하지 마세요.** `.gitignore`에 추가하고, 팀원끼리는 따로 전달합니다.

### 3-2. 프론트엔드

```bash
cd frontend/squirrellogistics
yarn            # 또는 npm install
yarn start      # http://localhost:3000
```

`frontend/squirrellogistics/.env` (선택. 없으면 대부분 `http://localhost:8080`을 사용)

```env
REACT_APP_API_BASE_URL=http://localhost:8080
REACT_APP_API_URL=http://localhost:8080
REACT_APP_API_HOST=http://localhost:8080
REACT_APP_API_ROOT=http://localhost:8080
REACT_APP_GOOGLE_CLIENT_ID=<구글 클라이언트 ID>
REACT_APP_KAKAO_REST_KEY=<카카오 REST 키>
REACT_APP_KAKAO_REDIRECT_URI=http://localhost:8080/oauth/kakao/callback
```

> 서버 주소용 환경변수 이름이 파일마다 4가지로 나뉘어 있고, `localhost:8080`이 코드 곳곳에 직접 적혀 있습니다. 배포할 때는 [12장](#12-알려진-이슈와-개선-과제)을 참고해 하나로 통일해야 합니다.

---

## 4. 폴더 구조

```
squirrelLogistics/
├── backend/squirrelLogistics/
│   └── src/main/java/com/gpt/squirrelLogistics/
│       ├── config/              # Security, JWT, CORS, WebSocket, 결제 설정, 인터셉터 등록
│       ├── controller/          # REST API (33개)
│       ├── service/             # 비즈니스 로직
│       │   ├── deliveryOrchestrator/   # 요청 생성 + 지명을 한 트랜잭션으로 묶음
│       │   └── housekeeping/           # 만료·실패·진행중 자동 전환
│       ├── repository/          # JPA 리포지토리 (네이티브 쿼리 포함)
│       ├── entity/              # JPA 엔티티 (28개)
│       ├── dto/                 # 요청/응답 DTO
│       ├── enums/               # 상태값
│       ├── external/api/kakao/  # 카카오 로컬·경로 API 클라이언트
│       ├── simulation/driver/   # 가상 트럭(위치 시뮬레이터)
│       ├── monitoring/          # @TimedEndpoint 응답시간 측정 AOP
│       └── common/              # 좌표·경로선 유틸
└── frontend/squirrellogistics/src/
    ├── api/          # 기능별 axios 호출 함수
    ├── components/   # 기능별 UI 컴포넌트
    ├── pages/        # 화면 단위 컴포넌트
    ├── routes/       # 역할별 라우터 (root, company, driver, admin, estimate, driversearch)
    ├── slice/        # Redux 슬라이스 (estimate, company, driverSearch)
    ├── hook/         # 커스텀 훅 (카카오맵, 이동, 필터 등)
    └── store.js
```

---

## 5. 시스템 구조 한눈에 보기

```mermaid
flowchart LR
    subgraph Browser["브라우저 (React)"]
        C[물류회사 화면]
        D[기사 화면]
        A[관리자 화면]
    end

    subgraph Server["Spring Boot"]
        F[JWT 필터] --> CT[Controller] --> SV[Service] --> RP[Repository]
        HK[자동 정리<br/>Housekeeping]
        SIM[가상 트럭<br/>DummyTracker]
    end

    DB[(MySQL)]
    KA[카카오 API]
    PG[아임포트]

    C & D & A -- REST + JWT --> F
    RP --> DB
    SV --> KA
    C -- 결제창 --> PG
    SIM -- WebSocket 위치 1초마다 --> D & C
    SIM --> KA
    HK --> DB
```

- **화면**은 로그인 후 `localStorage`에 `accessToken`, `userName`, `userRole`을 저장하고, 헤더가 `userRole`을 읽어 역할별 메뉴를 보여줍니다.
- **서버**는 요청마다 JWT 필터가 토큰을 확인한 뒤 Controller → Service → Repository → DB 순으로 처리합니다.
- **실시간 위치**는 실제 GPS가 아니라 서버 안의 가상 트럭이 만들어 WebSocket으로 보냅니다.

---

## 6. 핵심 데이터 모델

배송 데이터는 **배송 요청(DeliveryRequest)**과 **배송 할당(DeliveryAssignment)** 두 테이블이 중심입니다.

- **배송 요청** = 회사가 올린 주문서
- **배송 할당** = 기사가 그 주문을 맡았다는 기록. 실제 운송, 2차 결제, 리뷰, 신고가 모두 여기에 붙습니다.

```mermaid
erDiagram
    USER ||--o| COMPANY : "역할=COMPANY"
    USER ||--o| DRIVER : "역할=DRIVER"
    DRIVER ||--o{ CAR : 보유
    CAR }o--|| VEHICLE_TYPE : 차종

    COMPANY ||--o{ DELIVERY_REQUEST : 등록
    DELIVERY_REQUEST }o--|| VEHICLE_TYPE : "필요 차종"
    DELIVERY_REQUEST ||--|| PAYMENT : "1차 결제"
    DELIVERY_REQUEST ||--o{ DELIVERY_WAYPOINT : "경유지(0=픽업, 마지막=도착)"
    DELIVERY_WAYPOINT ||--o| DELIVERY_CARGO : 화물
    DELIVERY_CARGO }o--|| CARGO_TYPE : "화물 종류(취급주의/산간)"

    DELIVERY_REQUEST ||--o{ DELIVERY_ASSIGNMENT : "지명·수락"
    DRIVER ||--o{ DELIVERY_ASSIGNMENT : 담당
    DELIVERY_ASSIGNMENT ||--o| PAYMENT : "2차 결제"
    DELIVERY_ASSIGNMENT ||--o| ACTUAL_DELIVERY : "실제 운송 결과"
    DELIVERY_ASSIGNMENT ||--o{ DELIVERY_STATUS_LOG : "상태 기록"
    DELIVERY_ASSIGNMENT ||--o{ DELIVERY_TRACKING_LOG : "위치 기록"
    DELIVERY_ASSIGNMENT ||--o| DELIVERY_SCHEDULE : 일정
    DELIVERY_ASSIGNMENT ||--o| REVIEW : 리뷰
    DELIVERY_ASSIGNMENT ||--o{ REPORT : 신고
    REPORT ||--o{ REPORT_IMAGE : 사진
    REPORT ||--o{ ANSWER : "관리자 답변"
```

| 엔티티 | 주요 내용 |
|---|---|
| `User` | 로그인ID, 이름, 이메일, 전화, 비밀번호, 계좌, 사업자번호, 역할, SNS 로그인 여부 |
| `Company` | 주소, 기본 출발지 |
| `Driver` | 선호 지역, 면허번호·유효기간, 즉시 배차 가능 여부, 선호 시간대, 프로필 이미지 |
| `Car` | 차량번호, 차종, 보험 여부, 주행거리, 점검일, 상태(운행 가능/정비중) |
| `DeliveryRequest` | 출발·도착 주소, 화물 수·총 무게, 예상 요금, 거리, 희망 시작·종료 시각, 예상 경로선, 상태 |
| `DeliveryWaypoint` | 주소, 순서(`dropOrder`), 도착·하차 시각, 상태 |
| `DeliveryAssignment` | 수락·완료·취소 시각, 상태, 담당 기사, 2차 결제, 실제 운송 |
| `ActualDelivery` | 실제 거리, 무게, 취급주의·산간 여부, 실제 요금, 실제 경로선 |
| `Payment` | 결제 금액, 결제 수단, 상태, 아임포트 승인번호(`impUid`), 1차 결제 ID(`prepaidId`), 환불 기한 |
| `DeliveryStatusLog` | 운송 단계 기록 (언제 어떤 상태가 됐는지, 마지막 방문 경유지) |
| `DeliveryTrackingLog` | 위도·경도 기록 |

---

## 7. 상태값 정리

### 배송 요청 (`DeliveryRequest.status`)

```mermaid
stateDiagram-v2
    [*] --> REGISTERED: 공개 요청 생성
    REGISTERED --> PROPOSED: 특정 기사에게 지명
    PROPOSED --> REGISTERED: 기사 거절 / 지명 만료
    REGISTERED --> ASSIGNED: 기사 수락
    PROPOSED --> ASSIGNED: 지명 기사 수락
    REGISTERED --> FAILED: 기한 내 매칭 실패
    PROPOSED --> FAILED: 기한 내 매칭 실패
    REGISTERED --> RETRACTED: 회사가 요청 취소
```

| 값 | 의미 |
|---|---|
| `REGISTERED` | 공개 게시됨 (기사 목록에 노출) |
| `PROPOSED` | 특정 기사에게 지명됨 |
| `ASSIGNED` | 배차 완료 → 이후 진행은 할당에서 관리 |
| `FAILED` | 매칭 실패 (기간 경과) |
| `RETRACTED` | 요청자가 내림 |

### 배송 할당 (`DeliveryAssignment.status`)

```mermaid
stateDiagram-v2
    [*] --> UNKNOWN: 지명 (기사 응답 대기)
    [*] --> ASSIGNED: 공개 요청 수락
    UNKNOWN --> ASSIGNED: 지명 수락
    UNKNOWN --> CANCELED: 지명 거절·만료
    ASSIGNED --> IN_PROGRESS: 운송 당일 자동 전환
    ASSIGNED --> CANCELED: 시작 전 취소
    IN_PROGRESS --> COMPLETED: 기사가 완료 처리
    IN_PROGRESS --> FAILED: 12시간 미착수 자동 실패
    COMPLETED --> PAYMENTCOMPLETED: 정산 완료
```

### 운송 단계 기록 (`DeliveryStatusLog.status`)

`MOVING_TO_PICKUP` → `PICKUP_COMPLETED` → `MOVING_TO_WAYPOINT` → `ARRIVED_AT_WAYPOINT` → `DROPPED_AT_WAYPOINT` → (경유지만큼 반복) → `COMPLETED`
그 외: `ON_HOLD`(일시정지), `CANCELED`

### 결제 (`Payment.payStatus`)

| 값 | 의미 |
|---|---|
| `PENDING` | 결제 대기 (요청 생성 시, 운송 완료 후 2차 결제 생성 시) |
| `COMPLETED` | 1차 결제 완료 |
| `ALLCOMPLETED` | 2차 결제까지 완료 |
| `REFUNDED` | 환불 처리 |
| `FAILED` / `CANCELLED` | 실패 / 취소 |

---

## 8. 배송 한 건의 흐름 (상세)

```mermaid
sequenceDiagram
    autonumber
    actor C as 물류회사
    participant FE as React
    participant BE as Spring 서버
    participant K as 카카오 API
    participant PG as 아임포트
    actor D as 기사

    C->>FE: 주소·화물 입력
    FE->>K: 주소→좌표, 경로 거리
    FE->>FE: 예상 요금 계산
    C->>FE: 결제하기
    FE->>BE: POST /api/delivery/requests
    BE->>K: 경로 재계산(거리·경로선)
    BE-->>FE: requestId, paymentId (요청=REGISTERED, 결제=PENDING)
    FE->>PG: 결제창
    PG-->>FE: 결제 성공(impUid)
    FE->>BE: PUT /api/payment/first/{id}/success
    D->>BE: GET /api/delivery/requests (공개 목록)
    D->>BE: PUT /api/delivery/requests/{id}/accept
    BE-->>D: 할당 생성 (ASSIGNED)
    Note over BE: 운송 당일 자동 정리 → IN_PROGRESS
    D->>BE: POST /api/delivery/assignments/{id}/action (출발/픽업/도착/하차)
    BE-->>FE: WebSocket 위치 (1초마다)
    D->>BE: action = COMPLETE
    BE->>BE: 위치 기록으로 실제 거리·요금 계산, 2차 결제(PENDING) 생성
    C->>FE: 실계산 화면
    alt 실제 요금 > 예상 요금
        FE->>PG: 차액 2차 결제
        FE->>BE: PUT /api/payment/second/{id}/success
    else 실제 요금 < 예상 요금
        FE->>BE: PUT /api/payment/refund/{id}/success
    else 같음
        FE->>BE: PUT /api/payment/second/{id}/complete-without-payment
    end
    C->>BE: 리뷰 / 신고 등록
```

### ① 견적 작성 — 물류회사

- 화면: `/estimate`
- 출발지(픽업), 경유지(여러 개 가능), 최종 도착지를 입력하고 지점마다 화물(종류·무게)을 붙입니다.
- 브라우저가 **카카오 API를 직접 호출**해 주소를 좌표로 바꾸고, 전체 경로의 주행 거리(km, 올림)를 구합니다.
- 총 무게가 25톤을 넘으면 막습니다.
- 예상 요금은 **브라우저에서 계산**합니다.

  | 항목 | 금액 |
  |---|---|
  | 기본 요금 | 100,000원 |
  | 거리 | km당 3,000원 |
  | 무게 | 톤당 30,000원 (올림) |
  | 경유지 | 1곳당 50,000원 |
  | 취급주의 화물 포함 | +50,000원 |
  | 산간지역 화물 포함 | +50,000원 |

- 이 단계에서는 서버에 아무것도 저장되지 않습니다.

### ② 요청 저장 + 1차 결제

방법이 두 가지입니다.

**A. 공개 요청 (아무 기사나 수락 가능)**
1. "결제하기" → `POST /api/delivery/requests`에 `{ payment, request }`를 보냅니다.
2. 서버(`DeliveryRequestServiceImpl.create`)가 처리합니다.
   - 결제 레코드를 `PENDING`으로 생성
   - 요청을 `REGISTERED`로 저장
   - 카카오 로컬·경로 API로 **거리와 경로선을 다시 계산**해 덮어씀
   - 경유지를 순서대로 저장하고 각 경유지에 화물 저장
3. `requestId`, `paymentId`를 받아 결제 화면(`/company/payment`)으로 이동합니다.

**B. 지명 요청 (특정 기사에게 먼저 제안)**
1. "기사 지정하기" → 견적 데이터를 `sessionStorage`에 넣고 기사 검색 화면(`/driversearch`)으로 이동합니다.
2. 기사를 검색합니다. 조건은 이름 키워드, 즉시 배차 가능(`Driver.drivable`), 차종·최대 적재량, 거리순·평점순 정렬입니다.
3. 기사를 고르면 `POST /api/delivery/requests/propose` → `DeliveryOrchestrator.createAndPropose`가 **한 트랜잭션**으로 처리합니다.
   - 기사·회사·차종이 존재하는지 확인
   - 그 기사에게 같은 날 `ASSIGNED`·`IN_PROGRESS` 일정이 있으면 실패
   - 요청 생성(A와 동일) → 그 기사 앞으로 응답 대기 할당(`UNKNOWN`) 생성 → 요청을 `PROPOSED`로 변경

**결제**
- 결제 화면에서 결제 수단(신용카드·카카오페이·휴대폰·토스페이)을 고르면 아임포트 결제창(`IMP.request_pay`)이 뜹니다.
- 성공하면 `PUT /api/payment/first/{paymentId}/success`로 결제 수단·금액·승인번호를 보내고, 서버가 결제를 `COMPLETED`로 바꿉니다.
- 회사는 지명 요청의 **환불 가능 기한**을 정할 수 있고, 이 기한이 지나면 기사가 지명을 거절할 수 없습니다.

### ③ 기사 수락

**공개 요청 수락** — `PUT /api/delivery/requests/{id}/accept` → `DeliveryAssignmentService.accept`
1. 요청 행에 **DB 비관적 잠금**(`SELECT … FOR UPDATE`, 대기 3초)을 겁니다. 두 기사가 동시에 눌러도 한 명만 성공합니다.
2. 아래를 차례로 검사합니다.
   - 이미 다른 기사가 맡았는가 → `REQUEST_ALREADY_TAKEN`
   - 다른 기사에게 지명 대기 중인가 → `PROPOSED_TO_A_DRIVER`
   - 기사가 필요한 차종의 운행 가능한 차량을 갖고 있는가 → `VEHICLE_TYPE_MISMATCH`
   - 시작 시각 기준 앞뒤 24시간에 다른 일정이 있는가 → `SCHEDULE_CONFLICT`
3. 통과하면 요청을 `ASSIGNED`로 바꾸고 할당(`ASSIGNED`)을 생성합니다.

**지명 응답** — `/api/delivery/proposals`
- `GET`: 나에게 온 지명 목록
- `PUT /{requestId}/accept`: 위와 같은 검사 후 대기 할당과 요청을 모두 `ASSIGNED`로 변경
- `PUT /{requestId}/decline`: 할당을 `CANCELED`로 바꾸고 요청을 `REGISTERED`(공개)로 되돌림

기사 화면 `/driver/list`에서 공개 요청을 출발지·도착지·메모 키워드, 희망 날짜 범위로 검색하고 등록순·요금순·거리순으로 정렬할 수 있습니다. 상세 화면(`/driver/detail/:requestId`)에서는 예상 경로가 지도에 그려집니다.

### ④ 자동 정리 (Housekeeping)

- 위치: `service/housekeeping/`
- **정해진 시간에 도는 예약 작업이 아닙니다.** `/api/delivery/requests/**`, `/assignments/**`, `/proposals/**` API가 호출될 때 인터셉터가 끼어들어 실행합니다.
  - 최대 15초에 한 번만 실행 (잠금 + 마지막 실행 시각 확인)
  - 응답을 늦추지 않도록 별도 스레드(`CompletableFuture.runAsync`)에서 실행
  - 단계마다 별도 트랜잭션, 데드락이 나면 최대 3번 재시도

| 순서 | 작업 | 내용 |
|---|---|---|
| 1 | 지명 만료 | 희망 시작 시각이 지났는데 응답 없는 지명 할당 → `CANCELED` |
| 2 | 공개 전환 | 1번으로 풀린 `PROPOSED` 요청 → `REGISTERED` |
| 3 | 미착수 실패 | `IN_PROGRESS`인데 12시간 넘게 출발 기록 없음 → 할당 `FAILED` + **시스템 자동 신고** 등록 |
| 4 | 매칭 실패 | 희망 시작 + 12시간이 지나도 아무도 맡지 않은 요청 → `FAILED` |
| 5 | 당일 전환 | 오늘 시작하는 `ASSIGNED` 할당 → `IN_PROGRESS` |

### ⑤ 운송 진행 — 기사

- 화면: `/driver/ongoing`
- `GET /api/delivery/assignments/today`로 오늘 운송을 불러와 경로 지도, 남은 경유지, 화물 정보를 보여줍니다.
- 버튼을 누르면 `POST /api/delivery/assignments/{id}/action`이 호출되고, 서버(`applyAction`)가 **직전 상태를 확인한 뒤 다음 단계만 허용**합니다.

| 버튼(action) | 허용 조건 | 기록되는 상태 |
|---|---|---|
| `START_TO_PICKUP` | 아직 기록 없음 | `MOVING_TO_PICKUP` |
| `PICKUP_COMPLETED` | 픽업지로 이동 중 | `PICKUP_COMPLETED` → `MOVING_TO_WAYPOINT` |
| `ARRIVED_AT_WAYPOINT` | 경유지로 이동 중 | `ARRIVED_AT_WAYPOINT` (다음 경유지 번호) |
| `DROPPED_AT_WAYPOINT` | 경유지 도착 상태 | `DROPPED_AT_WAYPOINT` → 다음 경유지로 이동 |
| `SKIPPED_WAYPOINT` | 이동 중 (마지막 지점은 불가) | 다음 경유지로 바로 이동 |
| `PAUSE` | 언제나 | `ON_HOLD` |
| `COMPLETE` | 마지막 지점 도착·하차 상태 | `COMPLETED` → ⑥ 완료 처리 |

- 경유지 번호는 **0번이 픽업지, 마지막 번호가 최종 도착지**입니다.

**실시간 위치 (시뮬레이션)** — `simulation/driver/DummyTracker`, `DummyDriver`
- 실제 기사 GPS가 아니라 **서버 안의 가상 트럭**입니다.
  - 출발 버튼을 누르면 서울역 좌표에서 픽업지까지의 경로를 카카오에서 받아 옵니다.
  - 트럭은 그 경로선을 따라 **1초에 한 점씩** 이동합니다.
  - 구간이 끝날 때마다 다음 구간 경로를 새로 받아 이어 붙입니다. "우회" 옵션으로 경로 이탈을 흉내 낼 수 있습니다.
- 위치 전송(WebSocket, STOMP)
  - 접속 주소: `/ws` (SockJS)
  - `/user/queue/driver`: 기사 본인 화면
  - `/topic/driver/{driverId}`: 물류회사의 이용 기록 상세 화면
- 위치 저장: 20m 이상 움직였거나 5초가 지나면 `DeliveryTrackingLog`에 1건 저장합니다(최소 간격 2초).

### ⑥ 완료 처리 — 서버 자동

`COMPLETE` 버튼을 누르면 `completeAssignment`가 실행됩니다.
1. 위치 기록(`DeliveryTrackingLog`)을 이어 **실제 이동 거리와 경로선**을 만듭니다.
2. 화물 종류로 취급주의·산간 여부를 판단합니다.
3. **①과 같은 요금 공식**으로 실제 요금을 계산합니다. 경유지 수는 픽업지와 도착지를 뺀 개수입니다.
4. `ActualDelivery`(실제 거리·요금·경로선)를 저장합니다.
5. 1차 결제 ID를 가리키는 **2차 결제 레코드를 `PENDING`으로 생성**합니다.
6. 할당을 `COMPLETED`로 바꾸고 가상 트럭을 멈춥니다.

### ⑦ 정산 · 리뷰 · 신고 — 물류회사

**정산** (`/company/actualCalc`, `GET /api/actualCalc`)
- 예상 경로와 실제 경로를 지도에 겹쳐 보여주고 요금을 항목별로 비교합니다.

| 경우 | 처리 |
|---|---|
| 실제 > 예상 | 차액을 아임포트로 2차 결제 → `PUT /api/payment/second/{id}/success` → `ALLCOMPLETED` |
| 실제 < 예상 | 차액 환불 → `PUT /api/payment/refund/{id}/success` (**DB 기록만, 실제 카드 취소 없음**) |
| 같음 | `PUT /api/payment/second/{id}/complete-without-payment` |

**이용 기록** (`/company/history`)
- 캘린더에 날짜별 운송이 표시되고, 상세 화면에서 영수증·거래명세서(인쇄), 리뷰 작성·수정, 신고를 할 수 있습니다.

**리뷰** (`/api/review`)
- 할당 1건당 리뷰 1개, 별점 최대 5점입니다.
- 기사는 자기 리뷰 목록(`/driver/review`)에서 볼 수 있습니다.

**신고** (`POST /api/report`, multipart)
- 카테고리: 서비스, 경로 이탈, 파손, 미실행, 리뷰, 부적절 운송, 긴급, 기타
- 사진 최대 5장은 서버의 `uploads/` 폴더에 저장됩니다.
- 기사는 긴급 신고 모달로 신고할 수 있습니다. 관리자는 답변(`Answer`)을 달고 상태를 바꿉니다(`PENDING` → `IN_REVIEW` → `ACTION_TAKEN`·`REJECTED`·`CLOSED`).

---

## 9. 공통 기능 동작 방식

### 9-1. 회원가입 · 로그인

| 방식 | 흐름 |
|---|---|
| 일반 로그인 | `POST /api/auth/login` → 아이디·비밀번호(BCrypt) 확인 → JWT 발급(유효 2시간, 내용: loginId·role·userId) → 브라우저 `localStorage`에 저장 |
| 카카오 | 로그인 모달에서 역할(기사/회사)을 먼저 선택 → 카카오 인증 → 서버 `/oauth/kakao/callback` → JWT 발급 → `http://localhost:3000/oauth/success?token=…`로 리다이렉트 → 화면이 토큰 저장 |
| 구글 | 화면에서 구글 ID 토큰 획득 → `POST /api/auth/oauth/google` (역할 포함) → 신규면 해당 역할로 가입 → JWT 발급 |
| 회원가입 | `POST /api/auth/register/driver`, `/register/company` (아이디·이메일 중복 확인 API 별도) |
| 탈퇴 | 개인정보를 마스킹하고 역할을 `ETC`로 변경 → `ETC` 계정은 로그인 거부 |

- 이후 모든 요청에 `Authorization: Bearer <토큰>` 헤더를 붙입니다.
- 서버 `JwtAuthFilter`가 토큰에서 loginId를 꺼내 사용자 정보를 불러오고, Spring Security 인증 객체를 만듭니다.
- 기사 API 일부는 컨트롤러에서 토큰을 직접 해석해 `userId`를 꺼냅니다(`extractUserIdFromToken`, `DriverTokenValidService`).
- 회원정보를 수정하기 전에는 **본인 재인증**을 거칩니다. 일반 회원은 비밀번호 확인, SNS 회원은 SNS 재로그인(`SNSReAuthModal`, `ReLoginModal`)입니다.
- 비밀번호 재설정은 일회용 토큰 방식입니다(`/api/company/password/reset/*`).

### 9-2. 역할별 화면 분기

- 로그인 응답의 `role`을 `localStorage.userRole`에 저장합니다.
- 헤더(`pages/Layout/Header.js`)는 역할에 따라 메뉴를 바꿉니다. 비로그인은 게스트 메뉴, 그 외는 `COMPANY` / `DRIVER` / `ADMIN` 메뉴입니다.
- 프로필 버튼은 회사면 `/company`, 기사면 `/driver/profile`로 이동합니다.

### 9-3. 기사 일정 · 차량

- 월간 캘린더: `/driver/calendar/:year/:month` → `GET /api/delivery/assignments/schedules`
- 예약 상세(`/driver/schedule/:id`)에서 시작 전 운송을 취소할 수 있습니다(`PUT /api/delivery/assignments/cancel/{requestId}`).
- 차량 관리: `/driver/managevehicles` → `/api/cars` CRUD. 수락할 때 이 차량의 차종과 상태(`OPERATIONAL`)로 배차 가능 여부를 판단합니다.

### 9-4. 관리자 · 고객지원

- 공지·FAQ·약관: `/api/public/notices`, `/faqs`, `/policies` (조회·등록·수정·삭제)
- 1:1 문의: `/api/public/inquiry`, 신고 답변: `/api/public/answers`, `/api/report/answer/*`
- 사용자·차량·배송·정산·배너 관리 화면은 **화면만 있고 데이터는 mock**입니다(서버 API 미구현).

### 9-5. 성능 측정

- `@TimedEndpoint("이름")`을 붙인 API는 AOP가 응답 시간을 로그로 남깁니다.

---

## 10. 화면(라우트) 목록

| 영역 | 경로 | 화면 |
|---|---|---|
| 공통 | `/` | 메인 |
| | `/register` | 회원가입 |
| | `/oauth/success`, `/oauth/failure` | SNS 로그인 결과 |
| 견적 | `/estimate` | 견적 작성·요청 |
| | `/driversearch` | 기사 검색·지명 |
| 물류회사 | `/company` | 마이페이지 |
| | `/company/verify`, `/company/edit` | 본인인증 → 정보 수정 |
| | `/company/reset-password` | 비밀번호 재설정 |
| | `/company/payment`, `/company/paymentSuccess` | 결제 / 결과 |
| | `/company/history`, `/company/detailHistory` | 이용 기록 캘린더 / 상세(실시간 위치) |
| | `/company/actualCalc` | 실제 요금 정산 |
| | `/company/report`, `/company/reportList` | 신고 작성 / 목록 |
| | `/company/reviewList` | 리뷰 목록 |
| | `/company/reciept`, `/company/transactionStatement` | 영수증 / 거래명세서 |
| 기사 | `/driver/list`, `/driver/detail/:requestId` | 공개 요청 목록 / 상세·수락 |
| | `/driver/ongoing` | 오늘 운송 진행 |
| | `/driver/calendar/:year/:month`, `/driver/schedule/:id` | 일정 캘린더 / 예약 상세 |
| | `/driver/profile`, `/driver/editprofile`, `/driver/verification` | 프로필 / 수정 / 재인증 |
| | `/driver/managevehicles` | 차량 관리 |
| | `/driver/deliveredlist`, `/driver/deliveredetail/:assignedId` | 완료 운송 목록 / 상세 |
| | `/driver/review`, `/driver/reportlist` | 받은 리뷰 / 신고 목록 |
| 관리자 | `/admin`, `/admin/signup`, `/admin/find-id`, `/admin/password-reset` | 로그인·가입·계정 찾기 |
| | `/admin/dashboard` | 대시보드 |
| | `/admin/support/{faq,notices,inquiry,policy}` | 고객지원 관리 |
| | `/admin/management/{review,users,vehicles,deliveries,settlement,banners}` | 운영 관리 (리뷰 외 mock) |

---

## 11. API 목록

| 기본 경로 | 용도 | 주요 엔드포인트 |
|---|---|---|
| `/api/auth` | 인증 | `POST /login`, `POST /register/{driver\|company}`, `GET /exists/{loginId\|email}`, `POST /oauth/google` |
| `/oauth/kakao` | 카카오 로그인 | `GET /callback` |
| `/api/company` | 물류회사 | `POST /verify`, `PUT /profile`, `GET /mypage`, `GET /deliveries`, `POST /password/reset/*`, `POST /save-address`, `DELETE /account/delete` |
| `/api/driver` | 기사 | `GET·PUT /profile`, `POST·DELETE /profile/image`, `POST /auth/verify-password`, `PUT /auth/password`, `DELETE /auth/account` |
| `/api/cars` | 차량 | CRUD |
| `/api/vehicle-types`, `/api/cargo-types` | 차종·화물 종류 | `GET` |
| `/api/search-drivers` | 기사 검색 | `POST /search`, `GET /all` |
| `/api/delivery/requests` | 배송 요청 | `POST /`(생성), `POST /propose`(생성+지명), `GET /`(공개 목록), `GET /{id}`, `PUT /{id}/accept`, `PUT /{id}`, `DELETE /{id}` |
| `/api/delivery/proposals` | 지명 | `GET /`, `PUT /{requestId}/accept`, `PUT /{requestId}/decline` |
| `/api/delivery/assignments` | 배차·진행 | `GET /today`, `POST /{assignedId}/action`, `GET /schedules`, `GET /reservations/{requestId}`, `GET /history/{assignedId}`, `GET /reviews`, `PUT /cancel/{requestId}` |
| `/api/delivery/completed` | 완료 운송 | `GET /list`, `GET /{assignedId}/detail` |
| `/api/route`, `/api/delivery/route` | 위치 시뮬레이션 | `GET /start`, `GET /live` |
| `/api/payment` | 결제 | `POST /firstTry/{id}`, `PUT /first/{id}/success`, `POST /secondTry/{id}`, `PUT /second/{id}/success`, `PUT /second/{id}/failure`, `PUT /refund/{id}/success`, `PUT /second/{id}/complete-without-payment`, `GET /reciept`, `GET /transactionStatement` |
| `/api/actualCalc` | 정산 화면 | `GET /`, `GET /thisEstimate` |
| `/api/companyHistory` | 이용 기록 | `GET /`, `GET /calendar`, `GET /getTodayContent`, `GET /detailHistory`, `PUT /cancel` |
| `/api/review` | 리뷰 | `GET /`, `GET /list`, `POST /`, `PUT /{id}`, `DELETE /{id}` |
| `/api/report` | 신고 | `GET /list`, `POST /`(multipart), `/answer/*` |
| `/api/public/*` | 공지·FAQ·약관·문의·답변·이미지 | 조회 및 관리 |
| `/ws` | WebSocket | `/user/queue/driver`, `/topic/driver/{driverId}` |

---

## 12. 알려진 이슈와 개선 과제

> ✅ = 지금 코드에서 해결됨 (2026-11-12 확인)

### 🔴 보안 (배포 전 필수)

| 문제 | 위치 | 개선 방향 |
|---|---|---|
| ✅ JWT 서명 키가 코드에 고정 | `JwtTokenProvider` | 환경변수로 분리, 32바이트 이상 무작위 키 |
| DB 비밀번호·카카오 REST 키가 git 히스토리에 남아 있음 | `application.properties` | 키 교체 후 `.gitignore`에 추가, 히스토리 정리 |
| ✅ 카카오 REST 키가 프론트 코드에 하드코딩 | `api/estimate/estimateApi.js` | 주소·경로 조회를 서버를 거치게 변경 |
| ✅ 배송 요청 수정·삭제 API가 비로그인 허용 | `SecurityConfig` (`/api/delivery/requests/**` permitAll) | 인증 필수 + 본인 요청인지 확인 |
| ✅ 공지·FAQ·약관 쓰기 API가 공개 경로 | `/api/public/**` | 공개 경로는 GET만, 쓰기는 `ADMIN` 전용 |
| ✅ 역할(권한) 검사 없음 | 전체 | `hasRole('ADMIN')` 등 경로별 권한 또는 `@PreAuthorize` |
| ✅ 관리자 화면 라우트 가드 없음 | `routes/root.js` | 역할 확인 후 진입 |
| ✅ CORS `*` + 쿠키 허용 | `SecurityConfig`, `WebSocketConfig` | 허용 출처를 명시 |
| ✅ 테스트용 API가 공개 상태 | `/api/driver/test/*`, `/api/public/answers/test/*` | 삭제 또는 개발 프로필에서만 활성화 |

### 🟠 결제 · 정산

- [ ] **결제 금액 서버 검증 없음.** 결제 성공 API가 화면이 보낸 금액을 그대로 저장합니다. → 아임포트 서버에 `impUid`로 실제 결제 금액을 조회해 DB 금액과 대조해야 합니다.
- [x] **예상 요금을 화면에서 계산.** 서버는 받은 값을 그대로 저장합니다. → 서버에서 다시 계산하고, 요금 공식은 서버 한 곳에서만 관리합니다.
- [ ] **결제 전 요청이 공개됨.** 요청이 결제 전에 `REGISTERED`로 저장되고 기사 목록이 결제 상태를 보지 않습니다. → 결제 완료 후 공개하거나, 목록에서 결제 완료 건만 조회합니다.
- [ ] **환불은 DB 기록만** 하고 실제 결제 취소는 하지 않습니다(`RefundController` 주석 처리). → 아임포트 결제 취소 API를 연동합니다.
- [ ] 로그에 결제 키(`impKey`)가 출력됩니다.

### 🟡 구조 · 기능

- [ ] **위치 추적이 시뮬레이션.** 실서비스라면 기사 앱이 실제 GPS를 보내야 합니다.
- [ ] **자동 정리가 API 호출에 의존.** 사용자가 없으면 상태가 바뀌지 않습니다. → `@Scheduled` 예약 작업으로 전환합니다.
- [ ] **WebSocket 구독 권한 확인 없음.** `/topic/driver/{id}`를 누구나 구독할 수 있습니다.
- [ ] **신고 사진을 원본 파일명으로 저장.** 같은 이름이면 덮어써집니다. → UUID 파일명으로 저장합니다.
- [ ] 관리자 API(`/api/admin/*`)는 요구사항 정의서에 있지만 미구현이고, 관리자 리뷰 화면은 없는 경로(`/api/public/review`)를 호출합니다.

### ⚪ 코드 정리

- [x] `localhost:8080` 하드코딩이 42개 파일에 있고, axios 인스턴스가 8개, 서버 주소 환경변수 이름이 4종입니다. → axios 인스턴스 하나와 환경변수 하나로 통일합니다.
- [x] 토큰을 `accessToken`과 `token` 두 가지 키로 저장합니다.
- [x] 백업 파일(`*_prev.js`, `*_new.js`, `* origin.js`, `ButtonTest.js`), `console.log` 374개, `System.out.println` 74개가 남아 있습니다.
- [x] 빌드 경고 418개가 있고, 그중 `no-dupe-keys` 3건은 실제 버그일 수 있습니다.
- [x] 테스트 코드가 사실상 없습니다(기본 생성 2개).
- [x] 공용 DB에 `ddl-auto=update`를 쓰고 있어 엔티티를 바꾸면 모두의 스키마가 바뀝니다.

---

## 13. 협업 규칙

### 프론트엔드 폴더

`api`, `components`, `pages`, `routes`, `slice`, `hook` 안에 **기능별 하위 폴더**를 만들어 작업합니다.
- 폴더 이름은 영어 소문자로 시작합니다(한글 금지).
- 다른 팀원의 파일을 고쳐야 하면 먼저 상의합니다.

### 커밋

1. 커밋 전에 반드시 **fetch → pull**
2. 커밋 직후 바로 **push**
3. 메시지 형식

```
feat: 로그인 기능 추가

김도경, GPT-0
```

| 타입 | 용도 |
|---|---|
| `feat` | 새 기능 |
| `fix` | 버그 수정 |
| `refactor` | 리팩토링 |
| `style` | 코드 포맷 |
| `docs` | 문서 |
| `test` | 테스트 |
| `build` / `ci` | 빌드·CI 설정 |
| `perf` | 성능 개선 |
| `chore` | 기타 자잘한 수정 |

Jira 커밋 키: 백로그 → 업무명 클릭 → 커밋 만들기 → 키 복사

### 브랜치

- 기능 단위로 브랜치를 만들고, 기능이 끝나면 **만든 사람이** 삭제합니다. 남이 만든 브랜치는 삭제하지 않습니다.
- 만드는 방법
  - Jira: 백로그 → 업무명 클릭 → 브랜치 만들기 → repository 선택, Branch from `dev` → Create branch
  - Sourcetree: 브랜치 → Jira 브랜치와 같은 이름 입력 → 생성 → 왼쪽 목록에서 우클릭 → 원격 브랜치 추적
