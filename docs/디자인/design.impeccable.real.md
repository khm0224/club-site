---
name: 화물잇다
description: 화주와 화물차 기사를 바로 잇는 운송 서비스. 요금 공식과 진행 상황, 차량 위치를 숨기지 않고 보여 준다.
colors:
  waybill-ink: "oklch(45.7% 0.24 277.023)"
  waybill-ink-deep: "oklch(39.8% 0.195 277.366)"
  waybill-ink-deeper: "oklch(35.9% 0.144 278.697)"
  waybill-ink-focus: "oklch(51.1% 0.262 276.966)"
  ink-wash: "oklch(96.2% 0.018 272.314)"
  night-ink: "oklch(78.5% 0.115 274.713)"
  paper: "#ffffff"
  depot-gray: "#F5F6FA"
  ink: "oklch(20.8% 0.042 265.755)"
  ink-body: "oklch(27.9% 0.041 260.031)"
  ink-soft: "oklch(37.2% 0.044 257.287)"
  pencil: "oklch(44.6% 0.043 257.281)"
  field-stroke: "oklch(55.4% 0.046 257.417)"
  rule-strong: "oklch(86.9% 0.022 252.894)"
  rule: "oklch(92.9% 0.013 255.508)"
  rule-faint: "oklch(96.8% 0.007 247.896)"
  night: "oklch(12.9% 0.042 264.695)"
  map-ground: "#EEF2F7"
  status-waiting: "oklch(76.9% 0.188 70.08)"
  status-assigned: "oklch(58.5% 0.233 277.117)"
  status-moving: "oklch(68.5% 0.169 237.323)"
  status-loaded: "oklch(60.6% 0.25 292.717)"
  status-done: "oklch(69.6% 0.17 162.48)"
  error: "oklch(51.4% 0.222 16.935)"
typography:
  display:
    fontFamily: "Wanted Sans Variable, Wanted Sans, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "60px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Wanted Sans Variable, Wanted Sans, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "44px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Wanted Sans Variable, Wanted Sans, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    letterSpacing: "-0.01em"
  section-label:
    fontFamily: "Wanted Sans Variable, Wanted Sans, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
  body-lead:
    fontFamily: "Wanted Sans Variable, Wanted Sans, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 400
    lineHeight: 1.625
  body:
    fontFamily: "Wanted Sans Variable, Wanted Sans, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
  body-app:
    fontFamily: "Wanted Sans Variable, Wanted Sans, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
  label:
    fontFamily: "Wanted Sans Variable, Wanted Sans, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
  figure:
    fontFamily: "Wanted Sans Variable, Wanted Sans, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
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
  art: "32px"
  pill: "9999px"
spacing:
  gutter: "16px"
  gutter-md: "24px"
  gutter-lg: "32px"
  section: "80px"
  section-lg: "112px"
  container-public: "1280px"
  container-app: "1480px"
  sidebar: "240px"
components:
  button-primary:
    backgroundColor: "{colors.waybill-ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 16px"
  button-primary-hover:
    backgroundColor: "{colors.waybill-ink-deep}"
  button-primary-active:
    backgroundColor: "{colors.waybill-ink-deeper}"
  button-primary-landing:
    backgroundColor: "{colors.waybill-ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.lg}"
    height: "56px"
    padding: "0 28px"
  button-dark:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "0 16px"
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
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-body}"
    rounded: "{rounded.sm}"
    height: "28px"
    padding: "0 10px"
  segment-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    height: "40px"
  nav-item-active:
    backgroundColor: "{colors.rule-faint}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "0 12px"
  tab-active:
    textColor: "{colors.ink}"
    typography: "{typography.label}"
---

# Design System: 화물잇다

<!--
  2026-11-09 코드(frontend/src) 기준 기록. 팀 규칙 문서는 docs/design.md이고, 이 문서는 그것을 덮어쓰지 않는다
  (design.md 안의 규칙: "/impeccable document는 실행하지 않는다. 기록은 다른 이름으로 저장하고 합친다").
  2026-11-04 판(같은 파일 이름)을 갈아 끼운 것이다. 이전 판은 git 기록에 있다.
  이 문서는 코드에 실제로 있는 값만 적는다. design.md와 다른 곳은 맨 아래 "design.md와 다른 점"에 모았다. 어느 쪽으로 맞출지는 팀이 정한다.
  색 값은 Tailwind v4 팔레트의 oklch 값이다(코드는 indigo-700 같은 이름으로 쓴다). 이전 판의 #4338ca 같은 hex는 v3 값이라 고쳤다.
  live 패널용 부가 파일: .impeccable/design.real.json
-->

## Overview

**Creative North Star: "보이는 운송"**

화물잇다 화면은 맡긴 짐에 대해 아무것도 숨기지 않는 운송장이다. 다른 운송 서비스가 "믿어 달라"고 말하는 자리에 계산 과정과 갱신 시각을 둔다. 요금은 공식을 그대로 펼치고, 기사 위치는 지도 위 점과 마지막 갱신 시각으로, 진행 상황은 색 점과 글자를 함께 붙인 배지로 보여 준다. 그래서 가장 많이 쓰는 시각 장치는 장식이 아니라 데이터 조각이다. 굴러가는 금액, 갱신되는 지도, 바뀌는 상태 카드가 그렇다.

공개 화면(메인)과 앱 화면은 같은 재료를 다른 밀도로 쓴다. 메인은 운송장 소품(굵은 먹색 머리 줄, 점선 절취선, 영수증 프린터, 바코드)과 떠 있는 정보 카드, 화면에 들어올 때마다 다시 재생되는 연출로 넉넉하게 움직인다. 로그인 뒤 화주·기사 화면은 흰 판, 1px 괘선, 8~12px 모서리, 왼쪽 240px 사이드바로 조용하다. 두 쪽은 Wanted Sans 한 가족, 운송장 잉크(indigo-700) 한 가지 강조색, `tabular-nums`로 맞춘 숫자로 이어진다.

실제 고객, 후기, 평점이 없으므로 신뢰를 지어낸 숫자로 만들지 않는다. 예시 화면에는 "예시"라고 적고, 예시 금액은 실제 요금 공식으로 계산한 값만 쓴다.

**Key Characteristics:**
- 강조색은 운송장 잉크 하나. 화면의 주요 행동, 선택 메뉴 왼쪽 막대, 지도 위 현재 위치에 쓴다.
- 상태 배지는 흰 바탕 위에 색 점(또는 상태 아이콘) 하나와 글자로 쓴다. 색은 점에만 쓴다.
- 금액, 거리, 톤수, 시각은 `tabular-nums`로 쓰고 단위(원, km, 톤)를 붙인다.
- 메인 섹션은 흰색과 창고 회색을 번갈아 쓰고, 이야기 장면(이용 방법, 기사님)만 어두운 판을 쓴다.
- 앱의 카드와 입력창은 쉬는 상태에서 그림자가 없다.
- 움직임은 모두 `prefers-reduced-motion`에서 멈추거나 결과 화면을 바로 보여 준다.

## Colors

먹색 글자와 흰 종이 위에 운송장 잉크 한 색을 얹고, 상태 색은 배지 앞 작은 점에만 쓴다. 프로젝트가 직접 정의한 색 토큰은 `index.css`의 `--color-page`(depot-gray) 하나이고, 나머지는 Tailwind v4 기본 팔레트 이름으로 쓴다.

### Primary
- **운송장 잉크** (waybill-ink, `indigo-700`): 요금 확인, 이 조건으로 요청하기 같은 주요 버튼, 앱 사이드바 선택 메뉴의 왼쪽 3px 막대, 기사 탭바의 선택 글자와 위 막대, 로고, 섹션 라벨, 지도의 지나온 길과 현재 위치.
- **진한 잉크** (waybill-ink-deep, `indigo-800`): 주요 버튼 hover. 메인 마무리 운송장 판의 바탕.
- **가장 진한 잉크** (waybill-ink-deeper, `indigo-900`): 주요 버튼을 누르는 순간.
- **포커스 잉크** (waybill-ink-focus, `indigo-600`): 모든 키보드 포커스 링, 입력창 포커스 테두리, `Route`의 출발·도착 점.
- **잉크 번짐** (ink-wash, `indigo-50`): 히어로 맨 위 옅은 바탕과 그 위의 공개 머리글, 요금 검색창의 포커스 칸, 안내 `Alert`.
- **밤 잉크** (night-ink, `indigo-300`): 어두운 판 위의 섹션 라벨과 체크 표시.

### Neutral
- **종이** (paper, `white`): 카드, `Sheet`, 표, 입력창, 사이드바, 배지 바탕.
- **창고 회색** (depot-gray, `bg-page`): 앱 전체 바탕, 메인의 번갈아 쓰는 섹션, 요금 결과판, 직접 계산 판.
- **먹색** (ink, `slate-900`): 제목, 금액, 선택된 Segment·탭, 공개 머리글의 "시작하기", 기사님 섹션 바탕.
- **본문 먹색** (ink-body, `slate-800`): 기본 본문 글자(`body`), 배지 글자.
- **흐린 먹색** (ink-soft, `slate-700`): 폼 라벨, 테두리 버튼 글자.
- **연필색** (pencil, `slate-600`): 설명, 단위, 캡션, 선택되지 않은 메뉴.
- **입력 테두리** (field-stroke, `slate-500`): 입력창 테두리, 플레이스홀더, 선택되지 않은 탭과 공개 머리글 메뉴, 사이드바 그룹 이름. 흰 바탕에서만 4.5:1을 넘는다.
- **진한 괘선** (rule-strong, `slate-300`): 요금 검색창 테두리, 테두리 버튼과 Segment 틀의 링.
- **괘선** (rule, `slate-200`): 카드·사이드바·탭바 테두리, 표 줄.
- **옅은 괘선** (rule-faint, `slate-100`): `Sheet` 머리 아래 선, `InfoRow` 사이 선, 선택된 앱 메뉴 바탕.
- **밤** (night, `slate-950`): 이용 방법 스크롤 영상 섹션, 기사 폰 데모 본체.
- **지도 바닥** (map-ground, `#EEF2F7`): 실시간 위치 미리보기 지도 바탕. 지도 그림 안에서만 쓴다.

### Status
배지 앞 점은 `-500`, 상태 아이콘은 `-600`이다. 정의는 `utils/format.js`.
- **대기 호박색** (status-waiting, `amber-500`): 배차 대기, 정비 중, 인증 전.
- **배정 남색** (status-assigned, `indigo-500`): 배차 완료.
- **운행 하늘색** (status-moving, `sky-500`): 운송 중, 출발. 이 두 상태만 점이 은은하게 퍼진다.
- **상차 보라** (status-loaded, `violet-500`): 상차 완료.
- **완료 초록** (status-done, `emerald-500`): 완료, 하차 완료, 운행 가능, 인증 완료.
- **오류 장미** (error, `rose-700`, 짧은 문장은 `rose-600`, 칸 바탕은 `rose-50`): 입력 오류, 서버 오류, 위험 버튼.
- 취소, 운행 중지, 정지는 `slate-400` 점.

### Named Rules
**The One Stamp Rule.** 운송장 잉크는 한 화면에서 "지금 할 일" 또는 "지금 위치" 하나에만 찍는다. 두 번째 강조 행동은 먹색 버튼이나 테두리 버튼으로 내린다. 공개 머리글의 "시작하기"가 먹색인 이유다.

**The Dot-Only Color Rule.** 상태 색은 배지 앞의 점이나 아이콘에만 쓰고, 옆에는 항상 글자 라벨을 붙인다. 배지 바탕과 글자는 상태와 관계없이 흰색과 본문 먹색이다.

## Typography

**Display Font:** Wanted Sans Variable (with Wanted Sans, Apple SD Gothic Neo, Malgun Gothic, system-ui)
**Body Font:** Wanted Sans Variable

**Character:** 한 가족 안에서 굵기와 크기 차이만으로 위계를 만든다. 큰 제목은 700에 자간을 -0.02em으로 좁혀 단단하게 쓰고, 숫자는 또렷한 tabular 숫자로 자리를 고정한다. 한국어 낱말이 중간에서 끊기지 않게 `word-break: keep-all`을 전역으로 쓴다.

### Hierarchy
- **Display** (700, 40px → 52px(640px~) → 60px(1280px~), 1.2, -0.02em): 메인 히어로 제목 한 곳.
- **Headline** (700, 32px → 44px, 1.25, -0.02em): 메인 섹션 제목.
- **Title** (700, 24px, -0.01em): 앱 화면 제목(`AppTitle`), 차량 카드 이름. 기사 목록 화면의 `PageHead`는 23px → 26px에 아이콘 타일을 붙인다.
- **Section Label** (600, 18px, 운송장 잉크 / 어두운 판에서는 밤 잉크): 메인에서 맥락이 바뀌는 곳에만 쓴다(히어로, 기사님).
- **Body Lead** (400, 18px → 20px, 1.625): 히어로와 섹션 설명. 최대 폭 `max-w-xl`.
- **Body** (400, 15~17px): 메인 본문, 요금표 줄, 카드 설명.
- **Body App** (400·600, 14~16px): 앱 본문, 메뉴(15~16px), `InfoRow` 값(16px), 앱 버튼(14px).
- **Label** (600, 12~13px): 요금 검색창 칸 이름, 사이드바 그룹 이름, 탭바 글자(12px). 대문자 변환이나 넓은 자간은 쓰지 않는다.
- **Figure** (700, 44px, 줄 간격 1, tabular-nums): 요금 결과 합계. 히어로 카드는 26px, 기사 목록 카드는 21px(800).

### Named Rules
**The Steady Figure Rule.** 금액, 거리, 톤수, 시각은 항상 `tabular-nums`로 쓰고 단위를 바로 붙인다. 금액은 `won()`, 일반 숫자는 `num()`.

## Layout

- **컨테이너:** 공개 화면은 최대 1280px(`max-w-7xl`), 바깥 여백 16px → 24px(640px~) → 32px(1024px~). 앱 화면은 사이드바 오른쪽 본문이 최대 1480px이고, 운송 요청 작성 화면만 1152px(`max-w-6xl`)이다.
- **메인 첫 화면:** 히어로와 신뢰 포인트 띠가 합쳐서 한 화면 높이(`100svh - 64px`)를 채운다. PC는 문구(1.25)와 그림(0.75) 두 단에 요금 검색창이 아래 전체 폭으로 오고, 휴대폰은 문구 → 요금 검색창 → 그림 순서다.
- **메인 섹션 리듬:** 위아래 80px → 112px(1024px~). 두 단은 휴대폰에서 위아래로 쌓인다.
- **공개 머리글:** 64px, 아래로 스크롤하면 숨고 위로 올리면 나온다. 앵커 이동은 `scroll-padding-top: 5rem`이고, 먼 섹션은 바로 앞까지 순간 이동한 뒤 짧게 스크롤한다.
- **섹션 내비:** 1440px 이상에서만 화면 왼쪽 가운데에 짧은 선 목록으로 나타난다.
- **앱 틀(화주·기사 공통):** 1024px 이상은 왼쪽 240px 흰 사이드바(1px 오른쪽 괘선) + 창고 회색 본문. 그 아래 화주는 56px 머리줄 + 펼치는 메뉴, 기사는 56px 머리줄 + 화면 아래 64px 4칸 탭바(안전 영역 여백 포함).
- **터치 영역:** 앱 메뉴 44px(화주)·48px(기사), 탭바 64px, 입력 44px(휴대폰 큰 입력 48px).

## Elevation & Depth

앱 화면은 평평하다. 깊이는 흰 판과 창고 회색 바닥의 차이, 그리고 1px 괘선으로 만든다. 메인은 그 위에 "떠 있는 정보" 층 하나를 더 둔다. 그림자는 모두 먹색(15,23,42) 기반으로 넓고 옅게 아래로 떨어진다.

### Shadow Vocabulary
- **검색창** (`box-shadow: 0 8px 30px rgba(15,23,42,0.08)`): 히어로 아래 요금 검색창.
- **떠 있는 창** (`box-shadow: 0 24px 60px rgba(15,23,42,0.08)`): 실시간 위치 대시보드 예시 창.
- **떠 있는 카드** (`box-shadow: 0 18px 40px rgba(15,23,42,0.16)`, 작은 것 `0 14px 32px rgba(15,23,42,0.14)`): 히어로 정보 카드.
- **올린 카드** (`box-shadow: 0 16px 40px rgba(15,23,42,0.10)`): 차량 카드 hover.
- **드롭다운** (`box-shadow: 0 12px 32px rgba(15,23,42,0.14)`): 열린 `Dropdown` 목록.
- **머리줄 선** (`box-shadow: 0 1px 0 rgba(15,23,42,0.08)`): 앱의 휴대폰 머리줄 아래 선.
- **배지 바닥** (`box-shadow: 0 1px 0 rgba(15,23,42,0.03)`): 상태 배지 아래 아주 옅은 선.
- **영수증 종이** (`filter: drop-shadow(0 14px 18px rgba(30,27,75,0.28))`): 메인 마무리 운송장 판. 남색 기운의 그림자는 여기 한 곳뿐이다.

### Named Rules
**The Flat-At-Rest Rule.** 앱의 카드, 표, 입력창은 쉬는 상태에서 그림자를 쓰지 않는다. 그림자는 다른 것 위에 떠 있을 때나 hover 반응일 때만 생긴다.

## Shapes

모서리는 크기와 화면 종류에 따라 커진다. 작은 것일수록, 앱 화면일수록 덜 둥글다.
- 6px (`rounded-md`): 상태 배지, 로고 상자, 번호판, 개수 표시.
- 8px (`rounded-lg`): 앱 버튼, 입력창, Segment 안 버튼, 앱 메뉴, 알림.
- 12px (`rounded-xl`): 메인 버튼, 앱 카드와 `Sheet`, Segment 틀, 드롭다운 목록, 지도.
- 16px (`rounded-2xl`): 요금 검색창, 요금 결과판, 차량 카드, 히어로 정보 카드, `PageHead` 아이콘 타일, 프린터 본체.
- 24px (`rounded-3xl`): 직접 계산 판, 회원가입 카드.
- 32px: 히어로 그림 뒤 배경 판. 기사 폰 데모는 50px/38px로 실제 폰 모양을 따른다.
- 완전히 둥글게: 상태 점, 진행 점, 조건 일치 알약, 일시정지 버튼.

선은 1px이 기본이다. 굵은 선(2px 먹색)은 요금표 머리 줄과 신뢰 포인트 위 선처럼 "여기서부터 표"라는 뜻일 때만 쓴다. 선택된 앱 메뉴는 왼쪽에 3px 잉크 막대를 둔다. 운송장 소품에는 점선(절취선, 영수증 줄)을 쓴다.

## Components

### Buttons
단단하고 분명하다. 바뀌는 것은 색뿐이다(`transition-colors`).
- **Shape:** 앱 8px, 메인 12px.
- **Primary:** 잉크 바탕에 흰 글자, 600. 앱 40px·14px(`Button size="md"`), 폼 제출 48px·16px(`size="lg"`), 메인 56px·18px.
- **Hover / Active:** 한 단계, 두 단계 진한 잉크. 앱 버튼은 누를 때 `brightness-95`도 함께 쓴다.
- **Focus:** 2px 포커스 잉크 링을 2px 띄워 표시한다(`FOCUS`). 어두운 판에서는 띄우는 색을 바탕색에 맞춘다.
- **Disabled:** 옅은 잉크(`indigo-300`) 바탕, 금지 커서.
- **Outline:** 흰 바탕, 진한 괘선 1px 링, 흐린 먹색 글자.
- **Ghost:** 바탕 없이 연필색 글자, hover 때 옅은 회색 바탕.
- **Dark:** 먹색 바탕, 흰 글자, 36px. 공개 머리글의 "시작하기"와 "내 화면으로".
- **Light-on-dark:** 어두운 판 위의 흰 바탕과 먹색 글자.
- **Danger:** 흰 바탕, 장미색 글자와 링.

### Status Badge
- **Style:** 높이 28px, 6px 모서리, 흰 바탕, 1px 괘선 테두리, 13.5px 600 본문 먹색 글자. 앞에 8px 상태 점(`-500`) 또는 16px 상태 아이콘(`-600`, `StatusIcon`)을 둔다.
- **State:** 운송 중과 출발은 점이 은은하게 퍼진다(움직임 줄이기 설정에서는 숨김). 운송·배차 배지는 상태 아이콘이 작게 움직인다. 라벨은 백엔드 enum과 1:1이다.

### Cards / Containers
- **Corner Style:** 앱 `Card`·`Sheet` 12px, 메인 판 16~24px.
- **Background:** 흰색. 메인의 흰 섹션 안에서는 창고 회색 판을 쓴다.
- **Shadow Strategy:** 앱은 없다. 메인에서 떠 있는 것만 Elevation 참고.
- **Border:** 1px 괘선. `Sheet` 머리 아래는 옅은 괘선.
- **Internal Padding:** `Card` 20px, `Sheet` 머리 20px·16px, 메인 24px → 32~40px.

### Inputs / Fields
- **Style:** 높이 44px(휴대폰 큰 입력 48px·16px), 1px 입력 테두리, 8px 모서리, 흰 바탕, 14px 글자. 라벨은 항상 위에 둔다(`Field`, 14px 500).
- **Focus:** 테두리가 포커스 잉크로 바뀌고 2px 링이 생긴다.
- **Error:** 앱 폼(`Field`)은 입력 아래 12px 장미색(`rose-600`) 문장. 요금 검색창은 칸 이름 라벨을 그대로 두고 라벨만 `rose-700`, 칸 바탕은 `rose-50`으로 바꾼다. 칸 높이는 바뀌지 않는다. 오류 문장은 검색창 아래 안내 줄(서버 오류가 뜨는 줄)에 15px `rose-700`과 경고 아이콘으로 첫 번째 것만 보여 준다. 칸 순서는 출발지 → 도착지 → 거리다. 문장에 칸 이름이 없으면 "거리: 1~2,000km로 입력해 주세요"처럼 앞에 붙이고, 있으면("출발지를 입력해 주세요") 그대로 둔다. 오류 칸 입력에는 `aria-invalid="true"`를 붙이고, 안내 줄에 나온 칸의 입력만 `aria-describedby`로 그 줄과 연결한다. 첫 오류 칸으로 포커스를 옮긴다.
- **Disabled:** 아주 옅은 회색 바탕.
- **Dropdown:** 기본 select 대신 쓴다. 열린 목록은 흰 판, 12px, 드롭다운 그림자. 선택 항목은 잉크색 굵은 글자와 체크 표시, 키보드 ↑↓ Enter Space Esc Tab을 지원한다.

### Segment
- 흰 틀(12px, 진한 괘선 링, 안쪽 4px, 버튼 사이 4px) 안에 40px 버튼을 같은 폭으로 둔다. `ui.jsx`에 있다.
- 선택은 먹색 바탕에 흰 글자, 나머지는 연필색에 hover 때 옅은 회색. `radiogroup` / `radio` + `aria-checked`.

### Tabs
- 밑줄형. 15px 600, 선택은 먹색 글자와 2px 먹색 밑줄, 나머지는 입력 테두리색 글자. 개수는 tabular 숫자로 옆에 붙인다. 가로로 넘치면 스크롤바 없이 스크롤된다. ← → Home End 키를 지원한다.

### Navigation
- **공개 머리글:** 64px. 메인 맨 위에서는 잉크 번짐 바탕으로 히어로와 이어지고, 스크롤하면 흰 바탕이 된다. 메뉴는 15px 600 글자만 쓰고, 지금 보고 있는 섹션은 먹색, 나머지는 입력 테두리색이다. 오른쪽에 로그인(글자)과 시작하기(먹색 버튼)가 있다.
- **섹션 내비(메인, 1440px~):** 2px 짧은 선 목록. 평소에는 모두 같은 흐린 선이고, hover나 키보드 포커스가 간 선만 길어지면서 택배 상자 아이콘과 이름이 나타난다. 현재 섹션은 `aria-current`로만 알린다. 어두운 구간 위에서는 흰색이 된다.
- **앱 사이드바(화주·기사):** 240px 흰 판. 그룹 이름은 13px 입력 테두리색. 메뉴는 44px(기사 48px), 8px 모서리, 15~16px 600. 선택된 메뉴는 옅은 회색 바탕, 먹색 글자, 왼쪽 3px 잉크 막대. 상태별 메뉴는 앞에 상태 아이콘이 붙고, hover할 때만 움직인다.
- **기사 탭바(1024px 미만):** 화면 아래 64px 4칸. 24px 아이콘과 12px 글자, 선택은 잉크 글자와 위쪽 2px 막대.

### Fare Search (Signature)
항공권 검색창처럼 칸을 한 줄로 붙인 요금 검색(16px 모서리, 진한 괘선, 검색창 그림자). 1024px 이상은 출발지·도착지·거리·차종·톤수·버튼이 1px 세로선으로 나뉘고, 그 아래로는 위아래로 쌓인다. 칸 위에 13px 이름, 아래에 18px 값을 둔다. 결과는 창고 회색 판에 "출발 → 도착, 차종 톤수", 44px 합계, 항목별 금액(100원 올림 줄 포함)으로 나온다.

### Waybill Receipt (Signature)
메인 마무리 CTA. 먹색 프린터 본체(16px, 위 하이라이트, 상태 표시등, 배출구) 아래로 진한 잉크색 운송장 판이 위에서부터 2.1초 동안 인쇄되어 나온다. 판 왼쪽에는 고정폭 영수증 머리 줄, 제목, 점선으로 이은 요금 3줄, 바코드가 있고, 점선 절취선 건너 떼어 가는 쪽에 흰 버튼과 테두리 버튼이 있다. 화면 밖으로 나가면 다시 감기고, 움직임 줄이기 설정에서는 처음부터 다 보인다.

### Hero Floating Cards (Signature)
화물차 사진(윙바디)과 팔레트 상자 그림 위에 흰 정보 카드 세 장(예상 요금, 조건 일치, 진행 상태)이 각자 다른 박자로 떠 있다. 금액은 굴러가며 바뀌고, 조건 줄과 상태는 아래에서 올라오며 바뀐다(450ms). 오른쪽 아래에 36px 일시정지 버튼이 있고, 그림 전체는 `aria-hidden`이다.

## Do's and Don'ts

### Do:
- **Do** 한 화면의 주요 행동은 운송장 잉크 버튼 하나로 하고, 두 번째는 먹색이나 테두리 버튼으로 내린다(The One Stamp Rule).
- **Do** 상태는 `ShipmentBadge`, `DispatchBadge`, `VehicleBadge`로 쓰고, 색은 점에만 쓰며 글자를 함께 붙인다.
- **Do** 금액, 거리, 톤수, 시각에 `tabular-nums`와 단위를 붙이고 금액은 `won()`으로 쓴다.
- **Do** 버튼, 입력, 배지, 카드, Segment, Tabs, Dropdown은 `components/common/ui.jsx`에서 가져다 쓴다.
- **Do** 모든 버튼, 링크, 입력에 `FOCUS` 링을 붙이고, 색 변화에는 `transition-colors motion-reduce:transition-none`을 같이 쓴다.
- **Do** 앱 화면의 판은 흰 바탕, 12px, 1px 괘선으로 만들고 쉬는 상태에서 그림자를 쓰지 않는다.
- **Do** 예시 화면에는 "예시"라고 적고, 예시 금액은 실제 요금 공식으로 계산한 값만 쓴다.

### Don't:
- **Don't** 평점, 회원 수, 후기, 고객사 로고처럼 실제 데이터가 없는 신뢰 요소를 만들지 않는다.
- **Don't** 상태 배지를 색 바탕 알약으로 만들지 않는다. 지금 배지는 흰 바탕에 점 하나다.
- **Don't** 정보 글자에 `slate-400`을 쓰지 않는다(흰 바탕에서 2.56:1).
- **Don't** 반투명에 `backdrop-blur`를 쓴 머리글, 카드 안의 카드, 채도 높은 그라데이션을 쓰지 않는다.
- **Don't** 서버 오류 코드를 그대로 보여 주지 않는다. `errorMessage(err)`로 문장을 만든다.

## design.md와 다른 점 (2026-11-09 코드 기준)

팀 규칙(docs/design.md)과 실제 코드가 다른 곳이다. 어느 쪽으로 맞출지는 팀이 정한다. "코드 위치"는 대표 한 곳만 적었다.

### 코드가 바뀌었는데 design.md가 따라가지 않은 곳 (문서를 고칠 후보)

| 항목 | design.md | 실제 코드 | 코드 위치 |
|---|---|---|---|
| 상태 배지 모양 | 3.1: 완전히 둥근 알약, 12px, 옅은 바탕(-50) + 진한 글자(-700) + 링(-200) | 흰 바탕, 1px 괘선, 6px 모서리, 28px, 13.5px 먹색 글자 + 앞 점(-500) 또는 상태 아이콘(-600). 운송 중·출발 점이 퍼짐 | `ui.jsx` `Badge`, `format.js` |
| 화주 사이드바 | 3.7: 256px, 선택 = 잉크 바탕 흰 글자(12px) / 4.5: 240px | 240px. 선택 = 옅은 회색 바탕 + 먹색 글자 + 왼쪽 3px 잉크 막대, 8px 모서리 | `CompanyLayout.jsx` 91행 |
| 기사 메뉴 | 3.7: PC 상단 가로 메뉴(선택 = 잉크 번짐) / 4.6: PC는 메인 헤더 같은 글자 메뉴 | 1024px 이상은 화주와 같은 240px 사이드바. 그 아래는 56px 머리줄 + 64px 아래 탭바(전환 지점 1024px) | `DriverLayout.jsx` 57·124행 |
| 앱 컨테이너 | 2.4: 앱 화면 `max-w-6xl`(1152px) | 사이드바 오른쪽 본문 최대 1480px. 운송 요청 작성만 6xl | `CompanyLayout.jsx` 169행 |
| 섹션 내비 현재 위치 | 3.7: 현재 섹션 선만 길고 진하게, 현재 섹션 아이콘은 트럭 | 현재 위치를 보이게 표시하지 않음(`aria-current`만). 아이콘은 항상 택배 상자 | `MainPage.jsx` `SideNav` |
| 공개 머리글 오른쪽 | 3.7: 기사님 가입(글자) · 로그인 · 시작하기 | 로그인 · 시작하기(로그인 상태면 "내 화면으로") | `PublicHeader.jsx` 45행 |
| 히어로 트럭 | 3.8: 직접 그린 SVG `WingTruck` | 화물차 사진(`TruckPhoto`, `TRUCK_IMG.WING`) | `MainPage.jsx` `HeroArtScene` |
| 차량 카드 | 3.8: 직접 그린 SVG, hover 때 상차 → 출발 → 도착 이야기(3.6초) | 화물차 사진, hover 때 살짝 앞으로(왼쪽 8px, 1.04배) | `MainPage.jsx` `VehicleCard` |
| 마무리 CTA | 4.1-9: 운송장 판(24px) | 프린터 본체 + 인쇄되어 나오는 연출 추가, 판 모서리는 `receipt-edge`(톱니 가장자리) | `MainPage.jsx` `ReceiptPrint` |
| 화면 제목 | 3장: `PageTitle` | 앱 제목은 `AppTitle`(24px). 기사 목록 화면 5곳은 아이콘 타일이 붙은 `PageHead`(23→26px). `PageTitle`은 없음 | `ui.jsx` 278·614행 |

### 코드가 design.md 규칙을 어긴 곳 (코드를 고칠 후보)

| 항목 | design.md 규칙 | 실제 코드 | 코드 위치 |
|---|---|---|---|
| 고정폭 글꼴 | 2.2: `font-mono` 쓰지 않음 | 운송장 영수증 머리 줄과 바코드 번호에 `font-mono` | `MainPage.jsx` 203·235행 |
| 계속 움직이는 것 | 2.6: 화면에 보일 때만 움직인다 | 히어로 순환(타이머 2개 + 떠 있는 카드)이 화면 밖에서도 계속 돈다 | `MainPage.jsx` `useCycle` |
| `slate-400` 정보 글자 | 2.1: 금지 | 취소 상태 문구, 요청 번호(#), "내 차 확인 중…" 등. 아이콘 색까지 합치면 50곳이라 정보 글자만 따로 골라야 함 | `ShipmentViews.jsx` 42·134행, `OrderCard.jsx` 141행 |
| 임의 hex | 2.1: 소셜 로그인 버튼과 SVG·지도 그림 안만 예외 | 차고 쇼케이스 바탕 `#07090F`, 번호판 나사 `#8A6A00` | `GarageShowcase.jsx` 34·163행 |
| 그림자 값 | 2.5: 표에 있는 값만 | 앱 휴대폰 머리줄 `0 1px 0 …0.08`, 배지 `0 1px 0 …0.03`, 영수증 `drop-shadow(…30,27,75,0.28)`이 표에 없음 | `CompanyLayout.jsx` 153행, `ui.jsx` `Badge`, `index.css` 208행 |
| 예시 표시 | 1장 원칙 6, 4.1: 예시 화면에는 "예시"라고 적는다 | 히어로 정보 카드(예상 요금, 조건 일치, 진행 상태)에 예시 표시가 없음 | `MainPage.jsx` `HeroArtScene` |

### 참고
- 일시정지 버튼(`PauseToggle`)은 36px로 기사 화면 터치 기준(44px)보다 작다. 지금은 메인에서만 쓴다.
- 이 기록과 같이 쓰는 패널 파일 `.impeccable/design.real.json`은 갱신했고, `.impeccable/design.json`(design.md 기준)은 건드리지 않았다.
