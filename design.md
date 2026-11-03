# design.md: 화물잇다 디자인 시스템 (E안)

> 이 파일은 프로젝트의 **고정 디자인 규칙**이다. 새 화면을 만들거나 고칠 때(사람이든 AI든, Hallmark 포함) 이 문서를 최우선으로 따른다.
> 스택: React 19 + Tailwind CSS v4. 기준은 팀이 정한 **E안**(브랜드색 indigo-700)이고, 레퍼런스 실측 규칙을 그 위에 얹었다.

**코드 기준 파일 (여기와 다르면 코드가 기준이고, 이 문서를 고친다)**

| 무엇 | 파일 |
|---|---|
| 토큰 (페이지 배경, 폰트) | `frontend/src/index.css`의 `@theme` |
| 공통 컴포넌트 | `frontend/src/components/common/ui.jsx` |
| 상태 라벨·색, 포맷 함수 | `frontend/src/utils/format.js` |
| 공개 화면 헤더 | `frontend/src/components/layout/PublicHeader.jsx` |

---

## 0. 레퍼런스 분석 요약 (2026-11-03 실측)

| 사이트 | 측정 화면 | 가져온 것 |
|---|---|---|
| **센디** (sendy.ai) | 홈, 회원가입, 이메일 로그인, 비용계산기 | radius 8/12/16, 56px 메인 버튼, **선택형 옵션 카드**, 출발지·도착지 붙인 입력, 실시간 요금 요약 패널, 질문형 섹션 제목 |
| **Uber Freight** | 홈, 로그인 | 역할별 로그인 분기(화주/운송사), 최대폭 고정 컨테이너 |
| **Freightos** | 로그인 전 앱 화면 | 상태별 개수 타일, 결제 상태 구분 |
| **Loadsmart** | 홈 | 운송 단계 흐름(계획 → 실행 → 도착 → 정산) |

대시보드는 로그인 뒤라 직접 측정하지 못했고, 공개 앱 화면과 기능 설명을 바탕으로 정했다.

---

## 1. 원칙

1. **상태가 먼저 보인다.** 모든 운송 건은 상태 배지가 제일 먼저 눈에 들어온다.
2. **한 화면 한 목적.** 로그인은 로그인만, 요청은 요청만.
3. **선택은 카드로, 입력은 최소로.** 차종, 톤수처럼 정해진 값은 선택 카드로.
4. **돈은 항상 보인다.** 요청 화면에서는 예상 요금이 실시간으로 바뀐다.
5. **화주는 PC, 기사는 모바일.** 화주 화면은 데스크톱 우선, 기사 화면은 360px 모바일 우선.

---

## 2. 토큰

### 2.1 색

E안은 **Tailwind 기본 팔레트를 토큰으로 쓴다.** 임의 hex 클래스(`bg-[#...]`)는 금지(소셜 로그인 버튼만 예외).

| 용도 | 클래스 | 대비 |
|---|---|---|
| 브랜드 / 기본 버튼 | `bg-indigo-700` (#4338CA), hover `indigo-800`, active `indigo-900` | 흰 글자 7.9:1 |
| 브랜드 연한 배경 | `bg-indigo-50`, 링 `ring-indigo-200` | indigo-700 글자 7.07:1 |
| 페이지 배경 (앱) | `bg-page` (#F5F6FA, `index.css`) | |
| 카드 배경 | `bg-white` + `border border-slate-200` (그림자 없음) | |
| 본문 | `text-slate-800` / 제목 `text-slate-900` | |
| 보조 텍스트 | `text-slate-600` | `bg-page` 위 7.02:1 |
| 설명·힌트 | `text-slate-500` | 흰 배경 위 4.76:1. **`bg-page`·`slate-100` 위에서는 쓰지 않는다** (4.41:1) |
| 금지 | `text-slate-400`을 정보 텍스트에 쓰지 않는다 | 2.56:1 |
| 오류 | `text-rose-600` | 4.7:1 |
| 어두운 패널 | `bg-slate-900` + `text-slate-300` | 12:1 |

**금지:** 반투명 + `backdrop-blur` 헤더, 카드 안의 카드, 보라→파랑 그라데이션, 색 박스 두 개를 나란히 놓기만 한 역할 소개(AI 템플릿 느낌).

**톤 (2026-11-03 개정):** 기본은 현업 서비스처럼 믿음직하게, **강조 영역(메인 히어로, 대시보드 KPI, 빈 상태, 완료 화면)은 과감하게.**
- 앱 화면(목록, 폼, 상세)은 지금처럼 1px 선, 8px 모서리, 절제된 색.
- 강조 영역에서는 허용: 브랜드색 면(indigo-700~900) 큰 배경, 진한 남색·검정 배경, 큰 숫자와 큰 타이포(56px 이상), 사진·일러스트(화물차, 물류 현장), 단색 내 미묘한 그라데이션(indigo-700 → indigo-900처럼 같은 색 계열), `shadow-lg`, `rounded-2xl`.
- 강조 영역이라도 지키는 것: 4.5:1 글자 대비, 포커스 링, 지어낸 수치·후기 금지, 상태 배지 색 규칙.

### 2.2 폰트

- `index.css`: `--font-sans: "Pretendard Variable", "Pretendard", ...`
- `index.html`에서 Pretendard 가변 폰트 CDN을 로드한다(이미 들어 있음).

### 2.3 타이포그래피

| 역할 | 클래스 |
|---|---|
| 메인 h1 | `text-4xl sm:text-5xl font-extrabold leading-tight tracking-tight` |
| 페이지 제목 | `text-2xl font-bold` (`PageTitle`) |
| 섹션 제목 | `text-3xl font-bold`(공개 화면) / `text-xl font-bold`(앱 화면) |
| 본문 | `text-base` / 표·보조 `text-sm` / 캡션 `text-xs` |
| 금액 | `font-extrabold tabular-nums` + `won()` |

- 금액, 거리, 무게에는 `tabular-nums`를 붙이고, 표기는 `utils/format.js`의 `won()`, `num()`을 쓴다.
- **아이브로(제목 위 작은 라벨 알약)는 쓰지 않는다.** `uppercase tracking-widest` 라벨도 금지.
- "A · B · C"처럼 가운뎃점으로 이어 붙인 메타 문구 대신 쉼표나 "과/와"로 쓴다.

### 2.4 크기·모양

| 요소 | 값 |
|---|---|
| 버튼 기본 (`Button size="md"`) | 40px (`h-10`), `rounded-lg` |
| 메인·폼 제출 (`Button size="lg"`) | 48px (`h-12`), `rounded-lg` |
| 입력창 (`Input`) | 44px (`h-11`), `rounded-lg` |
| 선택 버튼 묶음 | 40px, 바깥 `rounded-lg`, 안쪽 `rounded-md` |
| 카드 · 패널 | `rounded-xl border border-slate-200 p-5` (`Card`) |
| `rounded-2xl`, `shadow-lg` | 강조 영역에서만 (2.1 톤 참고). `rounded-3xl`은 쓰지 않는다 |
| 컨테이너 | 공개 화면 `max-w-6xl mx-auto px-4 sm:px-6`. 1920px에서도 폭은 그대로, 여백만 늘어난다 |

- 기사 모바일 화면의 버튼은 최소 44px.

### 2.5 상태 표시 · 모션

- 모든 버튼, 링크, 입력에 키보드 포커스 표시: `ui.jsx`의 `FOCUS` 상수
  (`focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200`)
- `transition` / `transition-all` 대신 `transition-colors`만 쓰고, `motion-reduce:transition-none`을 같이 붙인다.
- `html, body`에 `overflow-x: clip` (`index.css`).
- 장식용 SVG에는 `aria-hidden="true"`.

---

## 3. 컴포넌트 (`components/common/ui.jsx`)

**버튼, 입력, 배지, 카드는 반드시 `ui.jsx`에서 가져다 쓴다.** 페이지마다 같은 모양을 클래스로 다시 쓰지 않는다. 모양을 바꿀 땐 `ui.jsx`만 고친다.

| 컴포넌트 | 용도 |
|---|---|
| `Button` | `variant`: primary / outline / danger / ghost, `size`: md / lg |
| `Field` + `Input` / `Select` / `Textarea` | 라벨은 항상 보이게. `hint`, `error`를 입력 아래에 |
| `Card` | 흰 카드 |
| `PageTitle` | 앱 화면 제목 + 설명 + 오른쪽 버튼 |
| `ShipmentBadge`, `DispatchBadge`, `VehicleBadge` | 상태 배지 |
| `Route` | 출발 → 도착 표시 (출발 = 채운 점, 도착 = 테두리 점) |
| `InfoRow` | 상세 화면 라벨: 값 |
| `Alert`, `Empty`, `Loading`, `Pagination` | 안내, 빈 상태, 로딩, 페이지 이동 |
| `Logo` | 로고 |

### 3.1 상태 배지 (`utils/format.js`)

백엔드 enum과 이름을 1:1로 맞춘다. 상태가 추가되면 백엔드 enum과 `format.js`를 같은 PR에서 같이 바꾼다.

| `SHIPMENT_STATUS` | 라벨 | 색 | `DISPATCH_STATUS` | 라벨 | 색 |
|---|---|---|---|---|---|
| REQUESTED | 배차 대기 | amber | ASSIGNED | 배차 완료 | indigo |
| ASSIGNED | 배차 완료 | indigo | DEPARTED | 출발 | sky |
| IN_TRANSIT | 운송 중 | sky | PICKED_UP | 상차 완료 | violet |
| COMPLETED | 완료 | emerald | COMPLETED | 하차 완료 | emerald |
| CANCELED | 취소 | slate (글자 `slate-600`) | CANCELED | 취소 | slate |

- 모든 배지 글자 대비 4.5:1 이상 (가장 낮은 것: amber 4.84:1).
- 색만으로 구분하지 않는다. 배지에는 항상 글자 라벨이 있다.

### 3.2 출발지·도착지 입력 (센디 패턴)

두 입력을 테두리 하나로 묶고, 앞에 `Route`와 같은 점을 둔다. 포커스는 각 줄에 `focus-within:ring-2 ring-inset ring-indigo-500`. 예시는 `pages/MainPage.jsx`의 `FareEstimator`.

### 3.3 선택 버튼 묶음 (Segmented)

차종, 톤수처럼 몇 개 중 하나를 고르는 값.

| 상태 | 클래스 |
|---|---|
| 묶음 | `rounded-lg border border-slate-300 p-0.5` |
| 기본 | `text-slate-600 hover:bg-slate-100` |
| 선택 | `bg-slate-900 text-white` |

`<button type="button" role="radio" aria-checked>`, 묶음에는 `role="radiogroup"`. 예시는 `MainPage.jsx`의 `Segmented`. 다른 화면에서도 쓰게 되면 `ui.jsx`로 옮긴다.

### 3.4 진행 타임라인 (운송 상세)

배차 대기 → 배차 완료 → 출발 → 상차 완료 → 하차 완료
(앞 두 단계는 `ShipmentStatus`, 뒤 세 단계는 `Dispatch`의 `departedAt`, `pickedUpAt`, `completedAt`)

- 지난 단계: 채운 원 `bg-indigo-600` + 시각(`dateTime()`)
- 현재 단계: 테두리 원 + 굵은 라벨
- 남은 단계: `bg-slate-200` 원 + `text-slate-500`
- 기사가 출발 전에 취소하면 요청은 다시 `배차 대기`가 된다. 화주 화면에 "기사님이 배차를 취소해 다시 기사님을 찾고 있어요"라고 안내한다.

### 3.5 빈 상태 · 로딩 · 오류

- 빈 상태: `Empty` (제목 + 설명 + 다음 행동 버튼 하나)
- 로딩: `Loading`. 전체 화면 스피너는 쓰지 않는다.
- 오류: `Alert type="error"` + `api/axios.js`의 `errorMessage(err)`. 서버 에러 코드를 그대로 보여주지 않는다.
- 되돌릴 수 없는 동작(요청 취소, 배차 취소)의 확인 버튼에는 동작을 그대로 쓴다(`요청 취소하기`). "확인"이라고 쓰지 않는다.

---

## 4. 화면별 규칙 (라우트는 `App.jsx` 기준)

### 4.1 메인 (`/`, `pages/MainPage.jsx`) — 2026-11-03 개편

**누구를 위한 화면인가**
- 주 사용자: 사무실 PC(1920px)로 들어오는 **화주 담당자**. 화물 콜센터에 전화로 요금을 묻던 사람. 궁금한 순서: 얼마야? → 믿을 만해? → 어떻게 진행돼?
- 보조 사용자: 휴대폰으로 들어오는 **기사**(40~60대). 큰 글씨, 운임 먼저.

**구성 (위에서 아래로 = 화주가 궁금한 순서)**
1. 헤더: 로고 + 페이지 안 이동 메뉴(이용 방법, 요금 안내, 차량 안내, 기사님 — 화면 순서와 같게). **아래로 스크롤하면 숨고 위로 올리면 나타남**(`PublicHeader`, 키보드 포커스가 들어오면 항상 보임).
   - **왼쪽 섹션 내비(`SideNav`, 1440px 이상)**: 평소엔 흐린 짧은 선(현재 섹션만 길고 진하게, 어두운 섹션에선 흰색). 마우스를 올리면 흰 패널로 펼쳐지며 섹션마다 택배 상자 아이콘이 점선 배송 경로로 이어지고, 현재 위치는 트럭 아이콘. 누르면 해당 섹션으로 이동. + 로그인/회원가입. `PublicHeader`에 `links`로 넘긴다.
2. **히어로 + 요금 검색**: 큰 제목(64px) + 설명 한 줄 + **항공권 검색창 형태의 가로 한 줄 요금 검색**(출발지 / 도착지 / 거리 / 차종 / 톤수 / 요금 확인). 결과는 아래에 합계(44px) + 항목별 금액 + `이 조건으로 요청하기`.
3. 신뢰 포인트 4개(회색 띠): 요금 공식 공개, 추가 요금 없음, 기사 직접 수락, 진행 상황 실시간. **히어로 + 신뢰 포인트가 첫 화면(헤더 제외 높이)에 딱 맞게 끝난다.**
4. 이용 방법(`#how`): **토스식 스크롤 재생.** 섹션(높이 1100vh)이 화면 맨 위(`top-0`, 헤더는 스크롤하면 숨으므로)에 고정된 채 스크롤한 만큼 이미지 시퀀스(`public/story/frames/f001~f255.webp`, Pexels 영상 4개의 핵심 4~5초를 초당 15장으로 뽑은 것, 약 9MB)를 캔버스에 그려 영상이 재생되는 것처럼 보인다. 배속처럼 보이지 않게 ① 보이는 프레임이 목표 프레임을 관성으로 따라가고 ② 단계 시작 15%는 화면을 멈추고 글을 먼저 보여준다. 단계(포장 0~59 / 상차 60~119 / 운송 120~179 / 배송 180~254 프레임)마다 왼쪽 아래 설명이 나타났다 사라지고, 아래 진행 막대가 찬다. 프레임은 섹션에 가까워지면 불러온다. 움직임 줄이기면 단계별 정지 사진 + 설명. 프레임을 못 불러오면 3D 그림 장면.
5. 요금 안내(`#fee`): 공식 블록(기본 + 거리 + 톤수 = 예상 요금) + 추가 금액 표 + 계산 예시
6. 차량 안내(`#vehicle`): 카고, 윙바디, 냉동탑차 카드(직접 그린 SVG 일러스트)
7. 기사님(`#driver`, 어두운 배경): 장점 4줄 + 기사 화면 예시(요청 카드) + 기사로 가입하기
8. 마무리 CTA + 푸터

**사진 · 그림**
- 히어로는 3D 트럭 + 택배 상자 2개(Fluent Emoji)를 하늘색 패널 위에 두고, 트럭·상자·카드 3개(예상 요금, 조건 일치, 운송 중)가 박자와 기울기를 달리해 떠다닌다(`animate-float-a/b/c`). 트럭 바닥 그림자는 트럭과 같은 박자로 줄었다 늘었다(`animate-shadow-c`). 실사 사진(`story/photo/hero-loading.webp`)은 지금 안 쓰지만 남겨둠.
- 차량 카드는 3D 트럭 그림(Fluent Emoji). 카드에 마우스를 올리면 트럭이 살짝 떠오르며 기울고, 바닥 그림자가 옅어지고, 눈꽃이 돈다.
- 사진 출처는 전부 Pexels 무료 라이선스(`story/video/CREDITS.txt`). 인물이 서비스를 추천하는 것처럼 쓰지 않는다.
- 3D 이모지 그림(Fluent Emoji, MIT, `story/*.png`)은 차량 카드와, 스크롤 영상을 못 불러올 때의 대체 장면에 쓴다.

**모션 규칙 (토스식 스크롤 연출)**
- 섹션은 화면에 들어올 때 아래에서 24px 올라오며 나타난다(`Reveal`, 700ms, 한 번만).
- 애니메이션은 transform, opacity만 바꾼다. 5초 넘게 자동으로 움직이는 영상·슬라이드에는 일시정지 버튼을 둔다. 움직임 줄이기(`prefers-reduced-motion`)면 전부 끈다.
- 새 라이브러리(GSAP 등)는 팀 합의 없이 추가하지 않는다.

**입력 요소 통일**
- 선택 상자는 브라우저 기본 `select` 대신 `ui.jsx`의 `Dropdown`을 쓴다(목록까지 디자인 통일, 키보드 ↑↓ Enter Esc 지원). 기존 화면의 `Select`는 순서대로 `Dropdown`으로 바꾼다.
- 숫자 칸의 위아래 화살표는 `index.css`에서 전체 제거. 단위(km, 톤)는 칸 안에 글자로.
- 입력 오류는 분홍 박스로 따로 띄우지 않고, **해당 칸의 라벨을 오류 문구로 바꾸고 칸 배경을 `bg-rose-50`** 으로. 서버 오류처럼 칸이 없는 오류만 아래 한 줄(아이콘 + `text-rose-700`).

**공개 마케팅 화면 규칙 (앱 화면과 다름)**
- 컨테이너 `max-w-7xl`, 본문 17~20px, 섹션 제목 44px, 섹션 위 작은 파란 소제목(`text-lg text-indigo-700`) 허용
- 카드 `rounded-2xl`, 큰 그림자는 검색창·화면 예시에만
- 섹션 배경은 흰색과 `bg-page`를 번갈아, 기사 섹션만 `bg-slate-900`
- 요금 숫자는 전부 `FeeCalculator.java` 공식에서 나온 값. 공식이 바뀌면 `FEE`, `EXTRAS`, 계산 예시, 기사 화면 예시 금액을 같이 고친다.
- **화면 예시는 허용하되** "화면 예시"라고 캡션을 달고, 금액은 공식대로 계산한 값만. 지어낸 회사명·기사명·후기·이용자 수·제휴 로고는 금지.

### 4.2 로그인 (`/login`)

- 카드 없이 흰 배경에 폭 360px 한 줄. 위에 `PublicHeader`. 순서: 제목 → 이메일 → 비밀번호 → `로그인`(lg) → 선 → 회원가입 링크.
- 개발용 샘플 계정 안내는 `import.meta.env.DEV`일 때만 보인다.
- 실패 문구는 서버 메시지 그대로("이메일 또는 비밀번호가 올바르지 않습니다").
- 만료로 돌아온 경우(`?expired=1`) 위에 `Alert type="info"`.

### 4.3 회원가입 (`/signup`)

- 먼저 역할 선택(화주 / 기사) 큰 선택 카드 2개. 메인에서 `?role=COMPANY|DRIVER`로 오면 건너뛴다.
- 역할별 폼: 화주는 회사 정보(사업자등록번호 `000-00-00000`), 기사는 면허 정보. 차량은 가입 후 `/driver/vehicles`에서 등록.
- 이메일 칸 옆에 중복 확인(`GET /api/auth/check-email`).

### 4.4 운송 요청 (`/company/requests/new`)

센디 비용계산기 레이아웃: **왼쪽 입력, 오른쪽 예상 요금 고정(sticky).**
- 섹션 제목은 질문형: "어디서 어디로 보내나요?", "어떤 차가 필요하세요?"
- 요금은 입력이 멈추면 0.4초 뒤 다시 계산(이미 구현됨).
- 모바일에서는 요금 패널이 화면 아래 고정 바(총액 + 버튼)로 바뀐다.

### 4.5 화주 대시보드 (`/company`)

- `CompanyLayout` 사이드바 + `bg-page` 본문
- 순서: KPI 타일(배차 대기 / 배차 완료 / 운송 중 / 이번 달 완료 / 이번 달 운송비, `GET /api/requests/summary`) → 진행 중인 운송 → 최근 요청 표
- KPI 타일을 누르면 해당 상태로 필터된 목록(`/company/requests?status=...`)으로 간다. 0이어도 숨기지 않는다.

### 4.6 기사 화면 (`/driver/*`, 모바일 우선)

- 공개 요청(`/driver/open`): 카드 리스트. 카드 순서: **요금(가장 크게)** → 출발 → 도착 → 상차 일시 → 차종·톤수 → `수락하기`
- 진행 중(`/driver/ongoing`): 현재 건을 크게, **다음 단계 버튼 하나만**: `출발` → `상차 완료` → `하차 완료`. `배차 완료` 상태에서만 `배차 취소`(danger).
- 하차 사진(PoD)과 정산은 2차 범위.

### 4.7 운송 상세 (`/company/requests/:id`)

- 상단: 요청번호 + 상태 배지 + (배차 대기일 때만) `요청 취소`
- 본문: 타임라인(3.4) + `InfoRow` 카드(화물, 차량·기사, 요금)

---

## 5. 반응형

| 구간 | 규칙 |
|---|---|
| < 640 | 1단, 표 → 카드, 요금 패널 → 하단 고정 바 |
| ≥ 1024 | 메인 히어로 2단, 요청 화면 2단 |
| ≥ 1440 | 폭은 `max-w-6xl` 그대로, 여백만 늘어난다 |

---

## 6. 체크리스트 (PR 올리기 전에)

- [ ] 버튼·입력·배지를 `ui.jsx`에서 가져다 썼다
- [ ] 키보드 Tab으로 이동할 때 포커스 링이 보인다
- [ ] 정보 텍스트에 `slate-400`을 쓰지 않았다
- [ ] 임의 hex, 그라데이션, `backdrop-blur`가 없다
- [ ] 상태 이름이 백엔드 enum과 같다
- [ ] 금액에 `won()` + `tabular-nums`
- [ ] 지어낸 수치, 후기, 로고가 없다
- [ ] `npm run lint`, `npm run build` 통과
