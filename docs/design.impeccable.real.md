---
name: 화물잇다
description: 화주와 화물차 기사를 바로 잇는 운송 서비스. 요금 공식과 진행 상황, 차량 위치를 숨기지 않고 보여 준다.
colors:
  signal-indigo: "#4338ca"
  signal-indigo-deep: "#3730a3"
  signal-indigo-deeper: "#312e81"
  signal-indigo-wash: "#eef2ff"
  signal-indigo-night: "#a5b4fc"
  paper: "#ffffff"
  depot-gray: "#f5f6fa"
  ink: "#0f172a"
  ink-soft: "#334155"
  ink-muted: "#475569"
  field-stroke: "#64748b"
  rule-strong: "#cbd5e1"
  rule: "#e2e8f0"
  night: "#020617"
  night-panel: "#0f172a"
  map-ground: "#eef2f7"
  status-waiting: "#b45309"
  status-assigned: "#4338ca"
  status-moving: "#0369a1"
  status-loaded: "#6d28d9"
  status-done: "#047857"
  status-error: "#be123c"
typography:
  display:
    fontFamily: "Pretendard Variable, Pretendard, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "60px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Pretendard Variable, Pretendard, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "44px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Pretendard Variable, Pretendard, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.33
  section-label:
    fontFamily: "Pretendard Variable, Pretendard, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.55
  body-lead:
    fontFamily: "Pretendard Variable, Pretendard, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 400
    lineHeight: 1.625
  body:
    fontFamily: "Pretendard Variable, Pretendard, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.6
  body-app:
    fontFamily: "Pretendard Variable, Pretendard, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.43
  label:
    fontFamily: "Pretendard Variable, Pretendard, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.4
  figure:
    fontFamily: "Pretendard Variable, Pretendard, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "44px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.025em"
    fontFeature: "tnum"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  panel: "24px"
  art: "40px"
  pill: "9999px"
spacing:
  gutter: "16px"
  gutter-md: "24px"
  gutter-lg: "32px"
  section: "80px"
  section-lg: "112px"
  container-public: "1280px"
  container-app: "1152px"
components:
  button-primary:
    backgroundColor: "{colors.signal-indigo}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 16px"
  button-primary-hover:
    backgroundColor: "{colors.signal-indigo-deep}"
  button-primary-active:
    backgroundColor: "{colors.signal-indigo-deeper}"
  button-primary-landing:
    backgroundColor: "{colors.signal-indigo}"
    textColor: "{colors.paper}"
    rounded: "{rounded.lg}"
    height: "56px"
    padding: "0 28px"
  button-dark:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.lg}"
    height: "44px"
    padding: "0 20px"
  button-outline:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 16px"
  input-field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "0 14px"
  card:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.lg}"
    padding: "20px"
  card-landing:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.xl}"
    padding: "24px"
  status-badge:
    rounded: "{rounded.pill}"
    padding: "2px 10px"
    typography: "{typography.label}"
  segment-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    height: "40px"
  nav-item-active:
    backgroundColor: "{colors.signal-indigo}"
    textColor: "{colors.paper}"
    rounded: "{rounded.lg}"
    padding: "10px 14px"
---

# Design System: 화물잇다

<!--
  이 문서는 2026-11-04 시점의 실제 코드(frontend/src)를 읽어서 만든 기록이다. 팀 규칙 문서는 루트의 design.md이고, 이 문서는 그것을 덮어쓰지 않는다.
  Windows는 파일 이름의 대소문자를 구분하지 않아 DESIGN.md를 만들면 design.md를 덮어쓴다. 그래서 이 이름으로 따로 둔다.
  같은 이름의 앞선 문서 design.impeccable.md는 의도 중심이고, 이 문서는 코드에 실제로 있는 값만 적는다. 둘이 다르면 이 문서가 코드에 가깝다.
  design.md 규칙과 코드가 다른 곳은 맨 아래 "design.md와 다른 점"에 모았다. 어느 쪽으로 맞출지는 팀이 정한다.
  live 패널용 부가 파일은 .impeccable/design.real.json (기존 .impeccable/design.json은 건드리지 않았다).
-->

## Overview

**Creative North Star: "보이는 운송"**

화물잇다의 화면은 맡긴 짐이 지금 어떤 상태인지를 숨기지 않는다. 요금은 공식 그대로 펼쳐 보이고, 기사 위치는 지도 위 점으로, 진행 상황은 색과 글자가 함께 붙은 배지로 보여 준다. 보통의 운송 서비스가 "믿어 달라"고 말하는 자리에, 이 시스템은 계산 과정과 갱신 시각을 놓는다. 그래서 가장 많이 쓰이는 시각 장치는 장식이 아니라 데이터 조각이다. 굴러가는 금액, 갱신되는 지도, 바뀌는 상태 카드다.

공개 화면(메인)과 앱 화면은 같은 재료로 다른 밀도를 낸다. 메인은 밝은 남색 기운의 히어로, 둥근 판(16~24px), 떠 있는 정보 카드, 스크롤에 맞춰 재생되는 영상처럼 넉넉하고 움직임이 있다. 로그인 뒤 화주·기사 화면은 흰 카드, 1px 괘선, 8~12px 모서리로 조용하다. 두 쪽을 잇는 것은 Pretendard 한 가족, 신호 남색(signal-indigo) 한 가지 강조색, 그리고 tabular-nums로 정렬된 숫자다.

신뢰는 지어낸 숫자로 만들지 않는다. 실제 고객·후기·평점이 없으므로, 예시 화면에는 "예시 화면"이라고 적고 예시 금액은 실제 요금 공식으로 계산한 값만 쓴다.

**Key Characteristics:**
- 강조색은 신호 남색 하나. 강조 버튼, 선택된 메뉴, 지도 위 현재 위치, 지나온 경로에 쓴다.
- 상태는 항상 색과 글자 라벨을 함께 쓴 배지로 보여 준다. 이름은 백엔드 enum과 1:1이다.
- 금액·거리·톤수·시각은 tabular-nums와 단위(원, km, 톤)를 붙여 쓴다.
- 섹션은 흰색과 창고 회색(depot-gray)을 번갈아 쓰고, 이야기 장면(이용 방법, 기사님)만 어두운 밤색 판을 쓴다.
- 앱 화면의 카드와 입력창은 쉬는 상태에서 그림자가 없다. 그림자는 다른 것 위에 떠 있는 정보에만 생긴다.
- 모든 움직임은 prefers-reduced-motion에서 멈추거나 결과 화면을 바로 보여 준다.

## Colors

먹색 글자와 흰 종이 위에 신호 남색 한 색을 얹고, 상태 색 다섯 가지는 기능 색으로만 쓰는 팔레트다. 코드에서는 Tailwind v4 기본 팔레트 이름(`indigo-700`, `slate-900` 등)으로 쓴다. 위 hex는 그 이름에 해당하는 값이다. 프로젝트가 직접 정의한 색 토큰은 `index.css`의 `--color-page`(depot-gray) 하나뿐이다.

### Primary
- **신호 남색** (signal-indigo, `indigo-700`): 강조 버튼(요금 확인, 이 조건으로 요청하기, 회원가입), 화주 사이드바의 선택된 메뉴, 로고 바탕, 섹션 라벨 글자, 지도의 지나온 길과 현재 위치 점. 한 화면에서 가장 중요한 행동이나 사실에 쓴다.
- **진한 신호 남색** (signal-indigo-deep, `indigo-800`): 강조 버튼에 마우스를 올렸을 때, 대시보드 예시의 선택 메뉴 글자.
- **가장 진한 신호 남색** (signal-indigo-deeper, `indigo-900`): 강조 버튼을 누르는 순간.
- **남색 물빛** (signal-indigo-wash, `indigo-50`): 히어로 맨 위의 옅은 바탕(아래로 흰색이 됨), 선택된 목록 줄, 기사 메뉴의 선택 바탕, 안내 알림 바탕.
- **밤 남색** (signal-indigo-night, `indigo-300`): 어두운 판 위의 섹션 라벨과 체크 표시. 흰 남색 대신 어두운 바탕에서 쓴다.

### Neutral
- **종이** (paper, `white`): 카드, 표, 입력창, 머리글 바탕.
- **창고 회색** (depot-gray, `#F5F6FA`, `bg-page`): 섹션을 번갈아 나누는 바탕, 앱 화면 전체 바탕, 요금 결과판과 직접 계산 판.
- **먹색** (ink, `slate-900`): 제목, 금액, 선택된 Segment 바탕, 지도의 출발·도착 표시, 두 번째 강조 버튼.
- **흐린 먹색** (ink-soft, `slate-700`): 라벨, 보조 버튼 글자.
- **연필색** (ink-muted, `slate-600`): 설명 문장, 표 머리글, 단위, 캡션. 흰 바탕과 창고 회색 위 모두에서 4.5:1을 넘는다.
- **입력 테두리** (field-stroke, `slate-500`): 입력창 테두리와 플레이스홀더. 입력창 테두리 3:1을 맞추려고 괘선보다 진하게 쓴다.
- **진한 괘선** (rule-strong, `slate-300`): 요금 검색창 테두리, 보조 버튼 테두리, Segment 틀.
- **괘선** (rule, `slate-200`): 카드 테두리, 표 줄, 섹션 경계, 머리글 아래 선.
- **밤** (night, `slate-950`): 이용 방법 스크롤 영상 섹션.
- **밤 판** (night-panel, `slate-900`): 기사님 섹션 바탕. 먹색과 같은 값이다.
- **지도 바닥** (map-ground, `#EEF2F7`): 실시간 위치 미리보기 지도 바탕. 지도 그림 안에서만 쓴다.

### Status (기능 색)
배지는 옅은 바탕(`-50`) + 진한 글자(`-700`) + 같은 계열 1px 링(`-200`)으로 쓴다. 정의는 `utils/format.js`.
- **대기 호박색** (status-waiting, `amber-700`): 배차 대기, 정비 중.
- **배정 남색** (status-assigned, `indigo-700`): 배차 완료. 신호 남색과 같은 값이다.
- **운행 하늘색** (status-moving, `sky-700`): 운송 중, 출발.
- **상차 보라** (status-loaded, `violet-700`): 상차 완료.
- **완료 초록** (status-done, `emerald-700`): 완료, 하차 완료, 운행 가능.
- **오류 장미** (status-error, `rose-700` 글자 / `rose-600` 짧은 문장): 입력 오류, 서버 오류, 취소 버튼.
- 취소·운행 중지는 회색(`slate-100` 바탕, `slate-600` 글자).

### Named Rules
**The One Signal Rule.** 신호 남색은 한 화면에서 "지금 할 일" 또는 "지금 위치" 하나에만 쓴다. 같은 화면에 두 번째 강조 행동이 있으면 먹색 버튼(button-dark)이나 테두리 버튼으로 내린다. 실시간 위치 섹션의 "화주로 시작하기"가 먹색인 이유다.

**The Label-With-Color Rule.** 상태 색은 혼자 쓰지 않는다. 점 하나에도 옆에 "운송 중" 같은 글자를 붙인다.

## Typography

**Display Font:** Pretendard Variable (with Pretendard, Apple SD Gothic Neo, Malgun Gothic, system-ui)
**Body Font:** 같은 Pretendard 한 가족

**Character:** 한 가족 안에서 굵기와 크기 차이만으로 위계를 만든다. 큰 제목은 700에 자간을 -0.02em으로 좁혀 단단하게, 본문은 보통 굵기에 넉넉한 줄 간격으로 둔다. 한국어 낱말이 중간에서 끊기지 않게 `word-break: keep-all`을 전역으로 쓴다.

### Hierarchy
- **Display** (700, 40px → 52px(640px~) → 60px(1280px~), 1.2, -0.02em): 메인 히어로 제목 한 곳.
- **Headline** (700, 32px → 44px, 1.25, -0.02em): 메인 섹션 제목. 스크롤 영상 단계 제목도 30px → 44px로 같은 결.
- **Title** (700, 24px): 차량 카드 이름, 앱 화면 제목(`PageTitle`), 스크롤 영상 정지판의 단계 이름.
- **Section Label** (600, 18px, 신호 남색 / 어두운 판에서는 밤 남색): 메인 섹션 제목 바로 위의 한 줄 라벨("요금 안내", "실시간 위치"). 공개 화면에서만 쓰고 앱 화면에서는 쓰지 않는다. 알약 모양, 대문자, 넓은 자간은 쓰지 않는다.
- **Body Lead** (400, 18px → 20px, 1.625): 히어로와 섹션 설명 문장. 최대 폭 약 36rem(`max-w-xl`).
- **Body** (400, 15~17px, 1.6): 메인 본문, 요금표 줄(17px), 카드 설명.
- **Body App** (400, 14px): 앱 화면 본문, 표, 버튼 글자.
- **Label** (600, 13px): 요금 검색창 칸 이름, 표 머리글, 배지(12px), 지도 표시. 대문자 변환과 넓은 자간은 쓰지 않는다.
- **Figure** (700, 44px, 줄 간격 1, -0.025em, tabular-nums): 예상 요금. 작은 쪽은 26~28px(히어로 카드, 기사 화면 예시).

### Named Rules
**The Steady Figure Rule.** 금액·거리·톤수·시각은 항상 `tabular-nums`로 쓰고 단위를 숫자 바로 뒤에 붙인다. 숫자가 굴러가며 바뀌어도 자리가 흔들리지 않아야 한다. 금액 표기는 `won()`, 일반 숫자는 `num()`을 쓴다.

## Layout

- **컨테이너:** 공개 화면은 최대 1280px(`max-w-7xl`), 앱 화면은 최대 1152px(`max-w-6xl`). 바깥 여백은 16px(휴대폰) → 24px(640px~) → 32px(1024px~, 공개 화면만).
- **첫 화면:** 히어로와 신뢰 포인트 띠가 합쳐서 정확히 한 화면 높이(헤더 64px 제외, `100svh`)를 채운다. 히어로는 PC에서 왼쪽 문구(1.25) + 오른쪽 그림(0.75) 두 단이고, 요금 검색창은 그 아래 전체 폭으로 놓인다.
- **섹션 리듬:** 메인 섹션은 위아래 80px(휴대폰) → 112px(1024px~). 섹션 안의 두 단은 간격 56px → 80px.
- **두 단 구성:** 요금 안내(요금표 0.85 : 직접 계산 1.15), 실시간 위치(목록 0.78 : 지도 1.22), 기사님(1 : 1). 휴대폰에서는 모두 위아래로 쌓인다.
- **요금 검색창:** PC(1024px~)에서는 출발지·도착지·거리·차종·톤수·버튼이 한 줄 칸으로 붙고 칸 사이를 1px 세로선으로 나눈다. 그 아래로는 칸이 위아래로 쌓이고 가로선으로 나뉜다.
- **고정 머리글:** 64px. 아래로 스크롤하면 숨고, 위로 올리면 다시 나온다. 키보드 포커스가 머리글 안에 있으면 항상 보인다. 앵커 이동 위치는 `scroll-padding-top: 5rem`.
- **섹션 내비:** 1440px 이상에서만 화면 왼쪽에 짧은 선 목록으로 나타난다.
- **앱 화면:** 화주는 1024px 이상에서 왼쪽 256px 사이드바 + 본문, 그 아래는 56px 상단바와 펼치는 메뉴. 기사는 64px 상단 가로 메뉴, 768px 아래에서는 화면 아래 4칸 탭바.
- **이용 방법 스크롤 영상:** 섹션 높이 1100vh 동안 화면에 고정되어, 스크롤한 만큼 255장의 프레임을 캔버스에 그린다. 네 단계마다 앞 15%는 화면을 멈추고 글을 먼저 보여 준다.

## Elevation & Depth

앱 화면은 평평하다. 깊이는 흰 카드와 창고 회색 바닥의 차이, 그리고 1px 괘선으로 만든다. 메인은 그 위에 "떠 있는 정보"라는 층 하나를 더 둔다. 히어로의 요금·상태 카드, 대시보드 예시 창, 지도 위 팝업, 열린 드롭다운이 그 층이다. 그림자는 모두 먹색(15,23,42) 기반으로 넓고 옅게, 아래로 떨어지는 방향이다.

### Shadow Vocabulary
- **검색창** (`box-shadow: 0 8px 30px rgba(15,23,42,0.08)`): 히어로 아래 요금 검색창.
- **떠 있는 창** (`box-shadow: 0 24px 60px rgba(15,23,42,0.08)`): 실시간 위치의 대시보드 예시 창.
- **떠 있는 카드** (`box-shadow: 0 18px 40px rgba(15,23,42,0.16)`, 작은 것은 `0 14px 32px rgba(15,23,42,0.14)`): 히어로의 예상 요금·조건 일치·진행 상태 카드.
- **올린 카드** (`box-shadow: 0 16px 40px rgba(15,23,42,0.10)`): 차량 카드에 마우스를 올렸을 때만.
- **팝업** (`box-shadow: 0 16px 40px rgba(15,23,42,0.18)`): 지도 위 "배송 완료" 알림.
- **드롭다운** (`box-shadow: 0 12px 32px rgba(15,23,42,0.14)`): 공통 Dropdown 목록.
- **현재 위치 점** (`box-shadow: 0 2px 8px rgba(67,56,202,0.5)`): 지도 위 신호 남색 점에만 쓰는 남색 그림자.

### Named Rules
**The Flat-At-Rest Rule.** 앱의 목록 카드, 표, 입력창은 쉬는 상태에서 그림자를 쓰지 않는다. 테두리로 충분하다. 그림자는 다른 것 위에 떠 있거나, 마우스를 올렸다는 반응일 때만 생긴다.

## Shapes

모서리는 크기와 화면 종류에 따라 커진다. 작은 것, 앱 화면일수록 덜 둥글다.
- 6px (`rounded-md`): 로고 상자, 지도 위 작은 표시, 작은 태그.
- 8px (`rounded-lg`): 앱 버튼, 입력창, Segment 안의 버튼, 알림.
- 12px (`rounded-xl`): 메인 버튼, 앱 카드, 사이드바 메뉴, 지도, KPI 칸, Segment 틀.
- 16px (`rounded-2xl`): 요금 검색창, 요금 결과판, 차량 카드, 대시보드 예시 창, 히어로 정보 카드.
- 24px (`rounded-3xl`): 직접 계산 판, 회원가입 카드.
- 40px: 히어로 그림 뒤 배경 판 한 곳.
- 완전히 둥글게: 상태 배지, 상태 점, 진행 표시 막대, 조건 일치 알약.

선은 1px이 기본이다. 굵은 선은 요금표 맨 위의 먹색 머리 줄처럼 "여기서부터 표"라는 뜻이 있을 때만 쓴다. 선택된 목록 줄은 왼쪽에 3px 신호 남색 막대를 둔다.

## Components

### Buttons
단단하고 분명하다. 한 화면에 강조 버튼은 하나.
- **Shape:** 앱 8px, 메인 12px.
- **Primary:** 신호 남색 바탕에 흰 글자, 굵기 600. 앱은 높이 40px·14px(`Button size="md"`), 폼 제출은 48px·16px(`size="lg"`), 메인은 48~56px·17~18px.
- **Hover / Active:** 마우스를 올리면 한 단계, 누르면 두 단계 진한 남색. 바뀌는 것은 색뿐이다(`transition-colors`).
- **Focus:** 2px 신호 남색(`indigo-600`) 링을 2px 띄워 표시한다(`ui.jsx`의 `FOCUS`). 어두운 바탕에서는 띄우는 색을 바탕색에 맞춘다.
- **Disabled:** 옅은 남색(`indigo-300`) 바탕, 금지 커서.
- **Outline:** 흰 바탕, 1px 진한 괘선 링, 흐린 먹색 글자. 보조 행동.
- **Dark:** 먹색 바탕, 흰 글자. 같은 화면에 이미 남색 버튼이 있을 때의 두 번째 행동.
- **Light-on-dark:** 어두운 판 위에서는 흰 바탕에 먹색 글자(기사로 가입하기).
- **Danger:** 흰 바탕, 장미색 글자와 링. 취소처럼 되돌릴 수 없는 행동에만.

### Status Badge
- **Style:** 완전히 둥근 알약, 12px 굵기 600, 좌우 10px. 옅은 상태색 바탕 + 진한 상태색 글자 + 1px 링.
- **State:** `ShipmentBadge`, `DispatchBadge`, `VehicleBadge`. 라벨은 백엔드 enum과 1:1(REQUESTED 배차 대기, ASSIGNED 배차 완료, IN_TRANSIT 운송 중, COMPLETED 완료, CANCELED 취소 / DEPARTED 출발, PICKED_UP 상차 완료, COMPLETED 하차 완료).

### Cards / Containers
- **Corner Style:** 앱 카드 12px(`Card`), 메인 판 16~24px.
- **Background:** 흰색. 흰 섹션 안에서는 창고 회색 판(요금 결과, 직접 계산).
- **Shadow Strategy:** 앱은 없음. 메인의 떠 있는 것만 Elevation 참고.
- **Border:** 1px 괘선(`slate-200`). 떠 있는 카드는 테두리 대신 같은 색 1px 링.
- **Internal Padding:** 앱 20px, 메인 24px(휴대폰) → 32~40px(PC).

### Inputs / Fields
- **Style:** 높이 44px, 1px 입력 테두리(`slate-500`), 8px 모서리, 흰 바탕, 14px 글자. 라벨은 항상 위에 보인다(`Field`).
- **Focus:** 테두리가 남색으로 바뀌고 2px 남색 링이 생긴다.
- **Error:** 입력창 아래 12px 장미색 문장으로 이유를 알려 준다. 요금 검색창에서는 칸 바탕이 옅은 장미색이 되고, 칸 이름 자리에 오류 문장이 대신 들어간다. 첫 오류 칸으로 포커스를 옮긴다.
- **Disabled:** 옅은 회색 바탕.
- **Number:** 숫자 입력칸의 위아래 화살표는 전역으로 없앤다.
- **Dropdown:** 브라우저 기본 select 대신 공통 `Dropdown`을 쓴다. 열린 목록은 흰 판, 12px 모서리, 드롭다운 그림자. 선택된 항목은 남색 굵은 글자 + 체크 표시. 키보드 ↑↓, Enter/Space, Esc, Tab을 지원한다.

### Segment (선택 버튼 묶음)
- 흰 바탕 틀(12px, 1px 진한 괘선 링, 안쪽 4px) 안에 높이 40px 버튼을 같은 폭으로 나란히 둔다.
- 선택된 버튼만 먹색 바탕에 흰 글자. 나머지는 연필색 글자, 마우스를 올리면 옅은 회색.
- `role="radiogroup"` / `role="radio"` + `aria-checked`. 톤수·차종·화물 종류처럼 고를 것이 2~4개일 때 쓴다.

### Navigation
- **공개 머리글:** 흰 바탕, 아래 1px 괘선, 높이 64px. 왼쪽 로고와 같은 페이지 안 이동 메뉴(15px, 연필색, 마우스를 올리면 옅은 회색 바탕과 먹색 글자). 오른쪽에 로그인(글자 버튼)과 회원가입(남색 버튼).
- **섹션 내비(메인, 1440px~):** 짧은 선 목록. 현재 섹션 선만 길고 진하다. 마우스를 올리거나 키보드로 가면 선이 길어지고 작은 택배 상자(현재 섹션은 트럭) 선 아이콘과 이름이 나타난다. 어두운 섹션 위에서는 흰색이 된다.
- **화주 사이드바:** 256px, 선택된 메뉴는 남색 바탕 흰 글자(12px 모서리), 나머지는 연필색. 아래에 계정 정보 판.
- **기사 메뉴:** PC는 상단 가로 메뉴(선택 = 남색 물빛 바탕 + 남색 글자), 휴대폰은 아래 탭바(아이콘 + 11px 글자, 선택 = 남색).

### Fare Search (Signature)
항공권 검색창처럼 칸을 한 줄로 붙인 요금 검색. 칸마다 위에 13px 칸 이름, 아래에 18px 입력값. 포커스가 들어간 칸은 바탕이 남색 물빛으로 바뀐다. 결과는 검색창 아래 창고 회색 판에 "출발 → 도착, 차종 톤수" 한 줄, 44px 합계, 항목별 금액 표(100원 올림 줄 포함)로 나온다. 항목 금액은 estimate API 응답을 그대로 쓴다.

### Live Map Preview (Signature)
로그인 뒤 대시보드를 미리 보여 주는 예시 창. 창 위에 "대시보드 · 예시 화면"과 "로그인 후 화면" 표시를 둔다. 지도는 지도 바닥색 위에 흰 큰 길, 경로는 큰 길 위로만 그린다. 지나온 길은 남색 실선, 남은 길은 옅은 남색 점선, 지난 위치는 흐려지는 흰 점. 현재 위치는 흰 테두리를 두른 남색 점이고, 갱신될 때 퍼지는 원을 두 번 그린다. 오른쪽 위에 "마지막 갱신 14:30"처럼 시각을 항상 보여 주고, 실제 5~10분 간격을 몇 초로 줄여서 보여 준다는 점을 문구로 밝힌다.

### Fee Playground (Signature)
요금 안내 섹션 오른쪽의 직접 계산 판(창고 회색, 24px). 거리 슬라이더(1~300km)와 Segment 세 개로 조건을 바꾸면 합계가 400ms 동안 굴러가며 바뀌고, 아래 도넛 그래프가 구성 비율을 보여 준다. 도넛 색은 기본 `indigo-700`, 거리 `indigo-400`, 톤수 `sky-400`, 차종 `violet-400`, 화물 `amber-400`. 항목에 마우스를 올리면 그 조각만 굵어지고 나머지는 흐려진다. 계산은 `FeeCalculator.java`와 같은 공식을 쓴다.

### Hero Floating Cards (Signature)
히어로 오른쪽 그림. 3D 트럭과 택배 상자(Microsoft Fluent Emoji, MIT) 위에 흰 정보 카드 세 장이 각자 다른 속도와 기울기로 떠 있다. 예상 요금 카드는 금액이 굴러가며 바뀌고, 조건 줄과 진행 상태는 아래에서 올라오며 바뀐다(450ms). 진행 상태 카드는 배차 대기 → 배차 완료 → 상차 완료 → 운송 중 → 하차 완료 순서로 상태 색 점과 라벨을 함께 바꾼다. 그림 전체는 `aria-hidden`이다.

## Do's and Don'ts

### Do:
- **Do** 한 화면의 강조 행동은 신호 남색 버튼 하나로 하고, 두 번째는 먹색이나 테두리 버튼으로 내린다(The One Signal Rule).
- **Do** 상태는 `utils/format.js`의 배지로, 색과 글자를 함께 보여 준다.
- **Do** 금액·거리·톤수·시각에 `tabular-nums`와 단위를 붙이고, 금액은 `won()`으로 쓴다.
- **Do** 예시 화면에는 "예시 화면"이라고 적고, 예시 금액은 실제 요금 공식으로 계산한 값만 쓴다.
- **Do** 버튼·입력·배지·카드·드롭다운은 `components/common/ui.jsx`에서 가져다 쓴다.
- **Do** 모든 버튼·링크·입력에 `FOCUS` 링을 붙이고, 색 변화에는 `transition-colors`와 `motion-reduce:transition-none`을 같이 쓴다.
- **Do** 움직이는 것(떠 있는 카드, 굴러가는 숫자, 스크롤 영상, 지도 갱신)은 prefers-reduced-motion에서 멈추거나 정지 화면으로 바꾼다.
- **Do** 앱의 카드·표·입력은 1px 괘선으로 나누고 쉬는 상태에서 그림자를 쓰지 않는다.

### Don't:
- **Don't** 평점, 회원 수, 후기, 고객사 로고처럼 실제 데이터가 없는 신뢰 요소를 만들지 않는다.
- **Don't** 상태 색을 글자 없이 점이나 색만으로 쓰지 않는다.
- **Don't** 정보 글자에 `slate-400`을 쓰지 않는다(흰 바탕에서 2.56:1).
- **Don't** 반투명 + `backdrop-blur` 머리글, 카드 안의 카드, 보라에서 파랑으로 가는 그라데이션을 쓰지 않는다.
- **Don't** 서버 오류 코드를 그대로 보여 주지 않는다. `errorMessage(err)`로 문장을 만든다.

## design.md와 다른 점 (2026-11-04 코드 기준)

팀 규칙(design.md, 2026-11-04 10:14 판)과 실제 코드가 다른 곳이다. 어느 쪽으로 맞출지 팀이 정해야 한다. "코드 위치"는 대표 한 곳만 적었다.

### 코드가 design.md 규칙과 다른 곳

| 항목 | design.md 규칙 | 실제 코드 | 코드 위치 |
|---|---|---|---|
| 자동으로 계속 움직이는 화면 | 4.1: 5초 넘게 자동으로 움직이는 영상·슬라이드에는 일시정지 버튼을 둔다 | 히어로 떠 있는 카드(계속 순환), 실시간 위치 지도(화면에 보이는 동안 계속 갱신)에 일시정지 버튼이 없다. 움직임 줄이기 설정에서만 멈춘다 | `HeroArt`, `TrackPreview.jsx` |
| 히어로 제목 크기 | 4.1: 큰 제목 64px | 최대 60px(40 → 52 → 60px) | `MainPage.jsx` 48행 |
| 페이지 안 이동 메뉴 | 4.1: 이용 방법, 요금 안내, 차량 안내, 기사님 | "실시간 위치"가 하나 더 있다 | `MainPage.jsx` `NAV` |
| 그라데이션 | 2.1: 보라→파랑 금지, 강조 영역은 같은 색 계열만 / 6장 체크리스트: 그라데이션 없음 | 남색→하늘색 그림 배경(`from-indigo-100 via-sky-100`), 하늘→남색 차량 카드 배경(`from-sky-50 to-indigo-50`), 히어로 남색 물빛→흰색 | `HeroArt`, `VehicleCard`, `MainPage.jsx` 43행 |
| `rounded-3xl` | 2.4: 쓰지 않는다 | 직접 계산 판, 회원가입 카드 두 곳 | `MainPage.jsx` 817행, `SignupPage.jsx` 98·120행 |
| 임의 hex | 2.1: 소셜 로그인 버튼만 예외 | 지도 바닥 `bg-[#EEF2F7]`, 지도 SVG의 길·공원·강 색 | `TrackPreview.jsx` 300행 |
| `slate-400` 정보 글자 | 2.1: 금지(2.56:1) | 20곳. 로딩 문구, 사이드바 이메일, 기사 탭바 비선택 글자(11px), 목록 보조 글자 등 | `ui.jsx` `Loading`, `DriverLayout.jsx` 42행 외 |
| `transition` 단독 | 2.5: `transition-colors`만 | 화주 사이드바·기사 메뉴가 `transition` | `CompanyLayout.jsx` 27행, `DriverLayout.jsx` 14행 |
| 버튼 모서리 | 2.4: 기본·메인·폼 모두 `rounded-lg` | 메인 버튼은 `rounded-xl` | `MainPage.jsx` `BTN` |
| Segment 모양 | 3.3: `rounded-lg border border-slate-300 p-0.5` | 메인 직접 계산은 `rounded-xl ring-1 ring-slate-300 p-1`, 버튼 사이 4px 간격 | `MainPage.jsx` `Segment` |
| 가운뎃점 메타 문구 | 2.3: 쉼표나 "과/와"로 | "대시보드 · 예시 화면", "기사 A · 카고 1톤", 스크롤 영상 "01 / 04 · 배차 대기" | `TrackPreview.jsx`, `ScrollFilm` |

### design.md 안에서 서로 다른 곳

| 항목 | 한쪽 | 다른 쪽 | 코드는 |
|---|---|---|---|
| 제목 위 작은 라벨 | 2.3: 아이브로 쓰지 않는다 | 4.1: 공개 화면에서 섹션 위 작은 파란 소제목 허용 | 4.1을 따른다(메인 섹션마다 있음) |
| 공개 화면 컨테이너 | 2.4·5장: `max-w-6xl` | 4.1: `max-w-7xl` | 4.1을 따른다. 공용 `PublicHeader`도 7xl이라 로그인·회원가입 머리글도 7xl이다 |
| 카드 모서리 | 2.4: `rounded-2xl`은 강조 영역에서만 | 4.1: 공개 화면 카드는 `rounded-2xl` | 4.1을 따른다 |

### 참고 (design.md 규칙은 아니지만 정리할 것)
- `index.css`에 정의만 있고 쓰지 않는 애니메이션: `animate-float`, `animate-kenburns`.
