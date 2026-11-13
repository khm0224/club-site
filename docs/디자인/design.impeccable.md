---
name: 화물잇다
description: 화주와 화물차 기사를 바로 잇는 운송 서비스. 요금 공식을 공개하고 진행 상황을 숨기지 않는다.
colors:
  waybill-ink: "oklch(45.7% 0.24 277.023)"
  waybill-ink-deep: "oklch(39.8% 0.195 277.366)"
  waybill-ink-wash: "oklch(96.2% 0.018 272.314)"
  page-paper: "#F5F6FA"
  surface: "#FFFFFF"
  ink-text: "oklch(20.8% 0.042 265.755)"
  ink-text-soft: "oklch(37.2% 0.044 257.287)"
  ink-muted: "oklch(44.6% 0.043 257.281)"
  rule-line: "oklch(92.9% 0.013 255.508)"
  field-stroke: "oklch(55.4% 0.046 257.417)"
  night-panel: "oklch(12.9% 0.042 264.695)"
  status-waiting: "oklch(55.5% 0.163 48.998)"
  status-moving: "oklch(50% 0.134 242.749)"
  status-done: "oklch(50.8% 0.118 165.612)"
  status-danger: "oklch(58.6% 0.253 17.585)"
typography:
  display:
    fontFamily: "Pretendard Variable, Pretendard, Apple SD Gothic Neo, Malgun Gothic, system-ui, sans-serif"
    fontSize: "60px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Pretendard Variable, Pretendard, sans-serif"
    fontSize: "44px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Pretendard Variable, Pretendard, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.33
  body-lead:
    fontFamily: "Pretendard Variable, Pretendard, sans-serif"
    fontSize: "20px"
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: "Pretendard Variable, Pretendard, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Pretendard Variable, Pretendard, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.4
  figure:
    fontFamily: "Pretendard Variable, Pretendard, sans-serif"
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
  pill: "9999px"
spacing:
  gutter: "16px"
  gutter-lg: "32px"
  section: "112px"
  section-sm: "80px"
  container: "1280px"
components:
  button-primary:
    backgroundColor: "{colors.waybill-ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 16px"
  button-primary-hover:
    backgroundColor: "{colors.waybill-ink-deep}"
  button-primary-landing:
    backgroundColor: "{colors.waybill-ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    height: "48px"
    padding: "0 24px"
  button-outline:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-text-soft}"
    rounded: "{rounded.md}"
    height: "40px"
  input-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-text}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "0 14px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "20px"
  status-badge:
    rounded: "{rounded.pill}"
    padding: "2px 10px"
    typography: "{typography.label}"
  segment-selected:
    backgroundColor: "{colors.ink-text}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    height: "40px"
---

# Design System: 화물잇다

<!-- 임페커블 document(scan mode) 형식으로 만든 문서. 기존 규칙 문서는 design.md이고, 둘을 비교해서 합칠 예정이다.
     Windows는 파일 이름의 대소문자를 구분하지 않아서 DESIGN.md를 만들면 design.md를 덮어쓴다. 그래서 이 이름으로 따로 둔다. -->

## Overview

**Creative North Star: "운송장"**

화물잇다 화면은 잘 인쇄된 운송장처럼 읽힌다. 운송장은 꾸미지 않는다. 출발지와 도착지, 무게와 차종, 금액과 상태를 정해진 자리에 굵게 찍어 두고, 누가 봐도 같은 순서로 읽히게 한다. 이 시스템도 같다. 흰 종이(surface)와 아주 옅은 회색 바닥(page-paper) 위에 진한 먹색 글자와 숫자를 크게 놓는다. 색은 도장처럼 한 곳에만 찍는다. 그 색이 운송장 잉크(waybill-ink)다.

분위기는 단단하고 담백하다. 부품은 그림자 대신 가는 선과 옅은 바닥색으로 나뉜다. 모서리는 8~12px로 적당히만 둥글다. 숫자(요금, 거리, 톤수, 시각)는 고정폭 숫자로 정렬해서 비교하기 쉽게 한다. 움직임은 상태가 바뀌었다는 사실을 알릴 때만 쓴다. 숫자가 굴러가거나, 위치가 갱신되거나, 짐을 싣고 출발하는 식이다.

화주는 사무실 PC에서 넓은 화면으로 보고, 기사는 운행 중 휴대폰으로 본다. 그래서 화주 화면은 표와 지도를 넓게 펼치고, 기사 화면은 큰 글씨와 큰 터치 영역을 쓴다. 지어낸 수치나 후기, 로고로 신뢰를 꾸미지 않는다. 신뢰는 공개한 요금 공식과 보이는 진행 상황으로 만든다.

**Key Characteristics:**
- 흰 바탕과 옅은 회색 바탕을 섹션 단위로 번갈아 쓰고, 어두운 섹션(night-panel)은 이야기 장면에만 쓴다.
- 브랜드 색은 한 화면의 강조 버튼과 현재 위치 같은 핵심 하나에만 쓴다.
- 상태는 항상 색 + 글자 배지로 함께 보여 준다.
- 금액·거리·시각은 tabular-nums로 정렬한다.
- 그림자는 쉬는 상태에 없고, 떠 있는 정보 카드와 마우스를 올렸을 때만 생긴다.

## Colors

먹색 글자와 흰 종이 위에 운송장 잉크 한 색만 찍는 팔레트다. 상태 색 네 가지는 기능 색으로만 쓴다. 색 값의 기준은 Tailwind v4 기본 팔레트(OKLCH)이고, 코드에서는 `indigo-700`, `slate-900` 같은 이름으로 쓴다.

### Primary
- **운송장 잉크** (waybill-ink): 강조 버튼, 선택된 메뉴, 지도 위 현재 위치, 지나온 경로, 로고 바탕. 한 화면에서 가장 중요한 행동이나 사실 하나에만 쓴다.
- **진한 운송장 잉크** (waybill-ink-deep): 강조 버튼 위에 마우스를 올렸을 때.
- **잉크 번짐** (waybill-ink-wash): 선택된 메뉴 바탕, 히어로 위쪽의 옅은 색, 안내 알림 바탕.

### Neutral
- **운송장 종이** (surface): 카드, 표, 입력창 바탕.
- **창고 바닥** (page-paper): 섹션을 번갈아 나누는 옅은 회색 바탕, 계산기 패널 바탕.
- **먹색** (ink-text): 제목, 금액, 선택된 버튼(segment) 바탕.
- **흐린 먹색** (ink-text-soft): 본문 강조, 보조 버튼 글자.
- **연필색** (ink-muted): 설명, 표 머리글, 단위. 흰 바탕과 page-paper 위 모두에서 4.5:1 이상을 지킨다.
- **괘선** (rule-line): 카드 테두리, 표 줄, 구분선.
- **입력 테두리** (field-stroke): 입력창 테두리. 3:1 대비를 맞추려고 괘선보다 진하게 쓴다.
- **야간 운행** (night-panel): 이용 방법 스크롤 영상, 기사님 섹션 같은 어두운 장면.

### Status (기능 색)
- **대기 주황** (status-waiting): 배차 대기.
- **운행 하늘** (status-moving): 운송 중, 출발.
- **완료 초록** (status-done): 완료, 하차 완료, 배송 완료 팝업.
- **경고 장미** (status-danger): 오류, 필수 표시, 취소 버튼.
- 배차 완료는 운송장 잉크 계열, 상차 완료는 보라(violet) 계열 배지를 쓴다. 정의는 `utils/format.js`.

### Named Rules
**The One Stamp Rule.** 운송장 잉크는 도장처럼 한 화면에 한 가지 의미로만 찍는다. 같은 화면에 강조 버튼이 둘이면 하나는 먹색이나 테두리 버튼으로 내린다.

**The Label-With-Color Rule.** 상태 색은 절대 혼자 쓰지 않는다. 항상 "운송 중", "완료" 같은 글자 배지와 함께 쓴다.

## Typography

**Display Font:** Pretendard Variable (with Apple SD Gothic Neo, Malgun Gothic)
**Body Font:** 같은 Pretendard 한 가족만 쓴다.

**Character:** 한 가족의 굵기 차이만으로 위계를 만든다. 제목은 굵고 자간을 살짝 좁혀(-0.02em) 단단하게, 본문은 보통 굵기로 넉넉한 줄 간격(1.6)에 놓는다. 한국어는 낱말이 끊기지 않게 keep-all로 줄을 바꾼다.

### Hierarchy
- **Display** (700, 40→52→60px, 1.2): 메인 히어로 제목 한 곳.
- **Headline** (700, 32→44px, 1.25): 메인 섹션 제목.
- **Title** (700, 24px): 카드 제목, 앱 화면 제목.
- **Body Lead** (400, 18→20px, 1.6): 섹션 설명 문장. 한 줄 최대 약 40자.
- **Body** (400, 15~17px, 1.6): 일반 본문. 앱 화면은 14px.
- **Label** (600, 13~15px): 입력창 라벨, 표 머리글, 배지. 대문자 변환과 넓은 자간은 쓰지 않는다.
- **Figure** (700, 28~44px, tabular-nums): 예상 요금, 기사님 수익 같은 큰 금액.

### Named Rules
**The Waybill Figure Rule.** 금액·거리·톤수·시각은 항상 tabular-nums로 쓰고, 단위(원, km, 톤)는 숫자 바로 뒤에 붙인다. 숫자가 바뀌면 자리가 흔들리지 않아야 한다.

## Layout

- **기준 폭:** 최대 1280px 가운데 정렬. 바깥 여백은 16px(휴대폰), 24px(태블릿), 32px(PC).
- **섹션 간격:** 위아래 80px(휴대폰), 112px(PC).
- **두 단 구성이 기본:** 메인 섹션은 PC에서 왼쪽 설명과 오른쪽 결과(요금표와 계산기, 목록과 지도)로 나누고, 휴대폰에서는 위아래로 쌓는다.
- **고정 머리글:** 머리글은 높이 64px이고, 아래로 스크롤하면 숨었다가 위로 올리면 다시 나온다. 앵커로 이동할 때 머리글에 가리지 않도록 scroll-padding-top을 80px로 둔다.
- **섹션 내비:** 1440px 이상 화면에서만 왼쪽에 짧은 선으로 표시한다.
- **기사 화면:** 360px 기준으로 설계하고, 터치 영역은 최소 44px로 한다.

## Elevation & Depth

쉬는 상태의 화면은 평평하다. 깊이는 바닥색 차이(흰색 위에 page-paper)와 1px 괘선으로 만든다. 그림자는 두 경우에만 생긴다. 다른 것 위에 떠 있는 정보(히어로의 요금·상태 카드, 대시보드 예시 창, 지도 위 팝업)와, 마우스를 올린 카드다. 그림자는 항상 먹색(15,23,42) 기반의 넓고 옅은 그림자다.

### Shadow Vocabulary
- **떠 있는 창** (`0 24px 60px rgba(15,23,42,0.08)`): 대시보드 예시 창처럼 큰 판.
- **떠 있는 카드** (`0 14px 32px rgba(15,23,42,0.14)`): 히어로의 작은 정보 카드.
- **올린 카드** (`0 16px 40px rgba(15,23,42,0.10)`): 차량 카드에 마우스를 올렸을 때.
- **팝업** (`0 16px 40px rgba(15,23,42,0.18)`): 배송 완료 같은 알림 팝업.

### Named Rules
**The Flat-At-Rest Rule.** 목록 카드, 표, 입력창은 쉬는 상태에서 그림자를 쓰지 않는다. 테두리로 충분하다.

## Shapes

모서리는 크기에 비례해서 둥글린다. 작은 것일수록 덜 둥글다.
- 6px: 로고 상자, 작은 표시.
- 8px: 앱 버튼, 입력창, 선택 버튼.
- 12px: 카드, 메인 큰 버튼, 지도.
- 16px: 차량 카드, 대시보드 예시 창.
- 24px: 계산기 패널처럼 섹션 안의 큰 판.
- 완전히 둥글게: 상태 배지, 점, 진행 표시.

선은 1px 괘선이 기본이다. 강조할 때는 굵은 선 대신 바닥색을 바꾼다. 단, 요금표 맨 위의 굵은 선처럼 운송장의 머리 줄 역할을 하는 선은 예외다.

## Components

### Buttons
- **Shape:** 앱 화면은 8px, 메인은 12px.
- **Primary:** 운송장 잉크 바탕에 흰 글자. 앱은 높이 40px·글자 14px, 메인과 폼 제출은 높이 48~56px.
- **Hover / Focus:** 마우스를 올리면 진한 잉크로 바뀌고, 누르는 순간 한 단계 더 진해진다. 키보드 포커스는 2px 잉크색 링을 2px 떨어뜨려 표시한다.
- **Outline:** 흰 바탕에 1px 회색 링. 보조 행동에 쓴다.
- **Danger:** 흰 바탕에 장미색 글자와 링. 취소 행동에만 쓴다.
- **Dark:** 먹색 바탕 버튼. 같은 화면에 이미 잉크 버튼이 있을 때 두 번째 행동에 쓴다.

### Status Badge
- **Style:** 완전히 둥근 알약 모양. 옅은 상태색 바탕, 진한 상태색 글자, 같은 계열의 1px 링.
- **State:** 백엔드 enum과 1:1로 맞춘다(REQUESTED 배차 대기, ASSIGNED 배차 완료, IN_TRANSIT 운송 중, COMPLETED 완료, CANCELED 취소).

### Cards / Containers
- **Corner Style:** 12px(목록 카드), 16px(차량 카드).
- **Background:** 흰색. 바닥이 흰 섹션 안에서는 page-paper 판을 쓴다.
- **Shadow Strategy:** 쉬는 상태에는 없다. Elevation 섹션 참고.
- **Border:** 1px 괘선.
- **Internal Padding:** 20~24px.

### Inputs / Fields
- **Style:** 높이 44px, 1px 테두리(field-stroke), 8px 모서리, 흰 바탕. 라벨은 항상 위에 보인다.
- **Focus:** 테두리가 잉크색으로 바뀌고 2px 잉크색 링이 생긴다.
- **Error / Disabled:** 입력창 바로 아래에 장미색 12px 문장으로 이유를 알려 준다. 비활성은 옅은 회색 바탕. 숫자 입력칸의 위아래 화살표는 없앤다.
- **Dropdown:** 브라우저 기본 select 대신 공통 Dropdown 부품을 쓴다. 키보드로 ↑↓, Enter, Esc를 쓸 수 있다.

### Segment (선택 버튼 묶음)
- 흰 바탕에 회색 링을 두른 틀 안에 버튼을 나란히 놓는다. 선택된 것만 먹색 바탕에 흰 글자.
- 톤수, 차종, 화물 종류처럼 고를 것이 2~4개일 때 드롭다운 대신 쓴다.

### Navigation
- **머리글:** 흰 바탕, 아래 1px 괘선, 로고, 같은 페이지 안 이동 메뉴(15px, 연필색). 마우스를 올리면 옅은 회색 바탕이 깔린다.
- **섹션 내비(메인):** 짧은 선 목록. 현재 섹션의 선만 길고 진하다. 마우스를 올리면 그 선이 길어지고, 작은 택배·트럭 선 아이콘과 이름이 나타난다. 어두운 섹션 위에서는 흰색으로 바뀐다.

### 운송장 요금표 (Signature)
- 맨 위에 굵은 먹색 선, 그 아래로 항목마다 가는 괘선을 둔 가격표. 왼쪽에 항목 이름, 오른쪽에 금액을 오른쪽 정렬로 둔다.
- 옆의 직접 계산 패널(page-paper, 24px 모서리)에서는 조건을 바꾸면 금액이 굴러가며 바뀌고, 원형 차트로 구성을 보여 준다.

### 실시간 위치 지도 (Signature)
- 옅은 회색 지도 위에 흰 도로. 경로는 도로 위로만 그린다. 지나온 길은 잉크색 실선, 남은 길은 점선이다.
- 현재 위치는 흰 테두리를 두른 잉크색 점이고, 갱신될 때 퍼지는 원을 한 번 그린다. 마지막 갱신 시각을 항상 보여 준다.

## Do's and Don'ts

### Do:
- **Do** 한 화면의 강조 버튼은 운송장 잉크 하나로 한다(The One Stamp Rule).
- **Do** 상태는 색 + 글자 배지로 함께 보여 준다.
- **Do** 금액·거리·시각은 tabular-nums와 단위로 쓰고, 요금은 `FeeCalculator.java`와 같은 공식으로 계산한다.
- **Do** 섹션은 흰색과 page-paper로 번갈아 나누고, 카드는 1px 괘선으로 나눈다.
- **Do** 모든 움직임은 prefers-reduced-motion에서 멈추거나 바로 결과를 보여 준다.

### Don't:
- **Don't** 평점·회원 수·후기·고객사 로고처럼 실제 데이터가 없는 신뢰 요소를 만들지 않는다.
- **Don't** 제목 위에 작은 알약 라벨이나 대문자에 넓은 자간을 준 라벨을 붙이지 않는다.
- **Don't** 카드 세 개를 `+`, `=` 기호로 이어서 공식을 늘어놓지 않는다(템플릿처럼 보인다).
- **Don't** 쉬는 상태의 목록 카드와 입력창에 그림자를 넣지 않는다.
- **Don't** 마우스를 올렸을 때 설명용 알약 라벨을 띄우지 않는다. 움직임 자체가 설명이 되게 한다.
