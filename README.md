# 화물잇다 — 화물 운송 플랫폼 (1차)

화주(회사)가 운송 요청을 올리면, 조건에 맞는 차량을 가진 기사가 직접 수락하고 **출발 → 상차 → 하차** 순서로 진행하는 서비스입니다.
팀 규칙은 `TEAM_GUIDE.md`, 테이블 설명은 `DB.md` / `erd.dbml` 을 따릅니다.

```
pro_01/
├─ backend/          Spring Boot 4.1 · Java 21 · JPA · Security(JWT)
├─ frontend/         React 19 · Vite 8 · Tailwind 4 · Redux Toolkit
├─ db/schema.sql     PostgreSQL 테이블 (문서 겸 직접 생성용)
└─ docker-compose.yml  로컬 PostgreSQL
```

## 1차 범위

| 화면 | 회사(COMPANY) | 기사(DRIVER) |
|---|---|---|
| 공통 | 메인, 로그인(이메일), 회원가입(회사/기사 선택) | ← 같음 |
| 업무 | 대시보드 · 운송 요청(요금 미리보기) · 요청 목록 · 상세(진행 타임라인) · 요청 취소 · 내 정보 | 요청 찾기(정렬) · 상세(수락 가능 여부) · 수락 · 진행 중(출발/상차/하차/취소) · 운송 내역 · 차량 등록/상태 · 운행 가능 토글 |

2차로 미룬 것: 결제, 경유지, 위치 추적, 배차 추천, 알림, 정보 수정, 차량 배정/검사 테이블.

## 실행 방법

### 0. 필요한 것
- Java 21, Node 20 이상 (팀 기준 Node 24)
- DB: **팀 공용 Supabase** (기본값). 주소 · 아이디는 설정에 들어 있고, **비밀번호만 환경변수 `DB_PASSWORD`** 로 넣습니다 (팀 채널에서 받기, 깃에 올리지 않기)
  - 혼자 테스트용 DB가 필요하면: Docker Desktop → `docker compose up -d` 후 `DB_URL=jdbc:postgresql://localhost:5432/pro01`, `DB_USERNAME=pro01`, `DB_PASSWORD=pro01`

### 1. 백엔드 (http://localhost:8080)
```bash
cd backend
./gradlew bootRun            # 윈도우: gradlew.bat bootRun
```
환경변수 (없으면 로컬 기본값 사용)

| 이름 | 기본값 | 설명 |
|---|---|---|
| `DB_URL` | 팀 Supabase pooler 주소 | 로컬 Docker 쓸 때만 변경 |
| `DB_USERNAME` | 팀 Supabase 아이디 | 로컬 Docker 쓸 때만 변경 |
| `DB_PASSWORD` | (없음 · **필수**) | 팀 채널에서 받기 |
| `JWT_SECRET` | 로컬 개발용 키 | 32바이트 이상. 배포 시 반드시 교체 |
| `CORS_ORIGINS` | `http://localhost:5173` | |
| `SEED_ENABLED` | `false` | `true` 면 빈 DB에 테스트 데이터 넣음 (**공용 Supabase 에서는 켜지 않기**) |

STS(이클립스): Run Configurations → Spring Boot App → **Environment 탭**에 `DB_PASSWORD` 추가 (윈도우 · 맥 동일).
IntelliJ: Run Configuration → Environment variables.
윈도우 터미널에서 실행할 때는 `gradlew.bat bootRun`.

### 2. 프론트엔드 (http://localhost:5173)
```bash
cd frontend
cp .env.example .env   # VITE_API_URL=http://localhost:8080
npm install
npm run dev
```

### 테스트 계정 (`SEED_ENABLED=true` 로 처음 켰을 때)
비밀번호는 모두 `test1234!`

| 이메일 | 역할 | 비고 |
|---|---|---|
| company1@test.com | 회사 | 다람쥐물류 — 요청 4건 (대기 · 배차 완료 · 운송 중 포함) |
| company2@test.com | 회사 | 도토리상사 — 요청 3건 (완료 포함) |
| driver1@test.com | 기사 | 12가3456 카고 1t — 진행 중 2건 |
| driver2@test.com | 기사 | 34나5678 윙바디 2.5t |
| driver3@test.com | 기사 | 56다7890 냉동탑차 5t |

## API 요약
응답은 모두 `{ success, data, message }`. 인증이 필요한 요청은 `Authorization: Bearer <토큰>`.

| 담당 | 메서드 · 경로 | 권한 |
|---|---|---|
| 회원 | `POST /api/auth/signup/company` · `/signup/driver` · `/login`, `GET /api/auth/check-email` | 누구나 |
| 회원 | `GET /api/users/me`, `PATCH /api/drivers/me/drivable` | 로그인 / 기사 |
| 운송 요청 | `POST /api/requests/estimate` | 누구나 |
| 운송 요청 | `POST /api/requests`, `GET /api/requests`(status, page), `GET /api/requests/summary`, `GET /api/requests/{id}`, `POST /api/requests/{id}/cancel` | 회사 |
| 배차 | `GET /api/requests/open`(sort=latest·fee·pickup), `GET /api/requests/open/{id}`, `POST /api/requests/{id}/accept` | 기사 |
| 운송 진행 | `GET /api/assignments`(filter=ALL·ACTIVE·COMPLETED·CANCELED), `GET /api/assignments/current`, `GET /api/assignments/{id}`, `POST /api/assignments/{id}/depart · pickup · complete · cancel` | 기사 |
| 차량 | `GET /api/vehicles/me`, `POST /api/vehicles`, `PATCH /api/vehicles/{id}/status` | 기사 |

### 상태 흐름
```
shipments:  REQUESTED ──수락──▶ ASSIGNED ──출발──▶ IN_TRANSIT ──하차──▶ COMPLETED
               │  ▲                 │
          회사 취소  └── 기사 배차 취소 ─┘  (출발 전만)
               ▼
            CANCELED
dispatches: ASSIGNED ▶ DEPARTED(출발) ▶ PICKED_UP(상차) ▶ COMPLETED(하차) / CANCELED
```
- 수락은 비관적 락(3초)으로 **동시에 두 명이 수락해도 한 명만** 성공 → 나머지는 409.
- 수락 조건: 운행 가능 상태 + `AVAILABLE` 차량 중 차종 · 톤수가 맞는 차량 보유.
- 요금은 서버 `FeeCalculator` 가 계산 (기본 5만 + km당 1,500 + 톤당 2만 + 차종/화물 할증, 100원 올림).

## 폴더 구조 (도메인 단위)
```
backend/src/main/java/com/bootcamp/backend/
├─ config/        Security, JPA, 테스트 데이터
├─ common/        응답 형식, 예외 처리, JWT, BaseTimeEntity
├─ user/          회원 · 회사 · 기사
├─ vehicle/       차량
├─ request/       운송 요청(shipments), 요금 계산
└─ assignment/    배차 · 운송 진행(dispatches)

frontend/src/
├─ api/           axios 인스턴스 + 도메인별 API 함수
├─ store/         userSlice (로그인 정보, 쿠키 저장)
├─ components/    common/ui.jsx(공통 UI), layout/(회사 사이드바 · 기사 상단 메뉴)
├─ pages/         Main · Login · Signup, company/*, driver/*
└─ utils/         상태 라벨 · 금액 · 날짜 포맷
```
