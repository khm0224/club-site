# 고칠 점 모음 (audit 끝난 뒤 한꺼번에 수정)

화면별 audit·harden 중에 "지금 말고 나중에"로 미룬 것만 모음. 고치면 줄 앞에 ✅.
기준 문서는 `docs/design.md`. 위치(줄 번호)는 적은 날 기준이라 조금 밀렸을 수 있음.

순서 (11-10 다시 정함, 2차 개발과 같이 감):
- **A. 지금 (2~3일)** ✅ 11-10 완료: ① design.md 규칙 4개 결정 ✅ → ② 공통 부품 · 대비 ✅ → ③ 2차에 안 바뀌는 화면 ✅ (+ 운송 내역 펼친 상세): 화주 내 정보 · 화주 인증 · 기사 인증 · 차량 · 차량 등록 · 대시보드
- **B. 그 화면을 다시 만들 때 같이**: 요청 목록 · 상세 · 등록(P2), 진행 중 · 운송 내역(P4), 기사 공고 목록 · 상세(P3, 내가 다시 만들 때)
- **C. 2차 막바지**: axe 전체 실측(0번) → critique → 모바일 adapt(2번) → 팀과 정할 것

---

## 0. 실측 확인 (audit 다 끝난 뒤 한 번)

- [ ] `@axe-core/playwright`(임시 폴더 설치, 프로젝트 의존성 변경 금지)로 완료 화면 전체를 1920·1366에서 검사 → 위반 항목 표. 11-09 회원가입·대시보드·요청 목록·요청 상세는 임페커블 audit을 코드 읽기로만 해서 대비 등은 실측 안 됨. 요청 등록부터는 harden 헤드리스 때 axe 같이 돌림

---

## 1. 모양 (critique 이후)

### 공통 (`components/common/ui.jsx`)
- [x] (11-10 A-2) 오류 `Alert`의 분홍 둥근 박스 → 박스 없이 경고 아이콘 + `rose-700` 한 줄 (메인 요금 검색창 서버 오류 줄과 같은 모양). 회원가입은 Alert가 제출 버튼 위에 있어서 뜰 때 버튼이 밀림 → 한 줄로 바뀌면 같이 해결. 요청 상세 취소 칸도 실패 시 오류 박스로 +56px 늘어남(박스 44 + 간격 12)
- [ ] 페이지 번호 `<` `>` 네모 (예전부터 보류)
- [x] (11-10 A-2) 현재 쪽 번호가 `bg-indigo-700` 채움 → 먹색으로 (사이드바 "운송 요청하기"와 강조색 겹침) — `Pagination` (11-09 요청 목록 audit)

### 화주 대시보드 `pages/company/DashboardPage.jsx` (11-09 audit)
- [x] (11-10 A-3) 로컬 `Card`(:217 근처) → `Sheet` (제목 18px/16px 엇갈림) + 표 첫 · 끝 칸 px-5로 제목과 맞춤
- [x] (11-10 A-3) 직접 만든 h1 26px(:88) → `AppTitle`(24px)
- [x] (11-10 A-3) 클래스로 만든 버튼 3개(:90, :149, :153) → `Button` · `buttonClass()`
- [x] (11-10 A-3) 알림 띠 → `Alert type="info" onClose` (Alert에 닫기 옵션 추가, 닫으면 "배차 대기" 칸으로 포커스)

### 화주 요청 목록 `pages/company/RequestListPage.jsx` · `components/company/ShipmentViews.jsx` (11-09 audit)
- [ ] 기간 선택(:193)이 금지된 예전 Segment 모양(`rounded-lg border p-0.5`), 방향키 이동 없음 → `Segment`
- [ ] 머리(:150-173)가 `PageHead`를 거의 그대로 다시 구현 → `PageHead`
- [ ] 행 버튼(ShipmentViews :99-107), 검색창(:185), 휴대폰용 요청 버튼(:170) → `Button` · `Input`. 검색창 테두리 slate-300은 대비 3:1 미달 (design.md 입력창 테두리 slate-500)
- [ ] 카드 hover 그림자 새 값(ShipmentViews :187 `0_6px_20px_-10px_rgba(...)`) → design.md 2.5 표의 "올린 카드" 값
- [ ] 줄마다 잉크색 [다시 요청] 버튼(최대 10개, ShipmentViews :107) → 테두리 버튼 ("도장은 한 번")
- [ ] 상·하 표시에 rose-600(ShipmentViews :140-141) → "상차 임박" 경고색과 겹침. Route 규칙(출발 채운 점, 도착 테두리 점)으로 — colorize
- [ ] 표 줄 정렬: "상차 시각이 지났는데 아직 배차 전이에요" 안내가 1280·1366에서 두 줄로 접혀 그 줄만 19px 높고, 가운데 정렬이라 운송비가 약 10px 내려감 → 표 안에서만 짧은 문구(예: "배차 전 · 상차 시각 지남") 또는 칸 위쪽 정렬 중 결정

### 화주 요청 상세 `pages/company/RequestDetailPage.jsx` (11-09 audit)
- [ ] 취소 버튼(:451), 전화·문자 버튼(:362-388)을 직접 만듦 → `Button` (disabled+opacity-60 대신 busy, 빨간색 값도 공통과 다름)
- [ ] 끝없이 반복되는 움직임 동시에 6개(:261 ping, :311, :320, :322 pulse, :326 step-flow, :349 step-dots) → 지금 단계 하나만 — quieter (아래 "퍼지는 점" 규칙 결정과 같이)
- [ ] `stroke="#fff"` 직접 쓴 색 한 곳

### 화주 요청 등록 `pages/company/RequestCreatePage.jsx` (11-09 audit)
- [ ] 화물 종류(:135-139) 라벨을 직접 만들고 Dropdown `buttonClassName`에 입력칸 모양을 다시 씀 → `<Field label="화물 종류" required><Dropdown/></Field>`

### 화주 내 정보 `pages/company/MyInfoPage.jsx` (11-09 audit)
- [x] (11-10 A-3) 인증 탭 링크(:166)가 Button 클래스를 손으로 복사 → `buttonClass()`
- [x] (11-10) 판 모서리 rounded-lg(:99, :115, :194) — 8px 결정과 같아서 그대로. 보조 글자 3곳 slate-600 (개인 화주 안내 줄 axe 위반 해결)

### 화주 인증 `pages/company/VerifyPage.jsx` · `components/verification/VerifyParts.jsx` (11-09 audit)
- [x] (11-10 A-3, `PrimaryAction to`) 승인 화면 "운송 요청하러 가기" 링크(:111)가 PrimaryAction 모양을 클래스로 다시 만듦 → 공통으로. 기사 인증 승인 화면 "차량 등록하러 가기"(driver/VerifyPage :184 근처)도 같음 (11-10 audit)
- [x] (11-10 A-3, `Alert quiet`) 지난 거절 안내 `Alert`(role="alert")가 들어올 때마다 급한 알림처럼 바로 읽힘 — 화주 · 기사 인증 둘 다(기사 :201 근처) → `type="info"` 또는 상태 표시로, 두 화면 같이 (11-10 audit)
- [x] (11-10 A-3) 이름 입력칸(:140) `tabular-nums` 중복(LINE_INPUT에 있음), `useLayoutMe()` 두 번 호출(:20, :29) — 코드 정리

### 기사 운송 공고 `pages/driver/OpenRequestListPage.jsx` · `OrderCard.jsx` · `OrderTable.jsx` (11-09 audit)
- [ ] 운행 꺼짐 스위치 트랙 slate-300 = 흰 바탕 대비 약 1.5:1(:273, WCAG 1.4.11)
- [ ] 카드 보기 ↔ 목록 보기 표기 통일: 경로 표시(카드 상·하 네모 vs 목록 점, design.md Route는 점), "운행 켜고 지원" vs "켜고 지원", 상세 버튼 스타일, 카드 요금 22px(design.md 4.6은 26px)
- [ ] 직접 만든 부품: 알약 모양 칩(:176, 앱 화면 금지 → Segment나 밑줄 Tabs), 검색창(:187), 빈 화면 "전체 보기"(:216), 카드·목록 BTN 상수
- [ ] 그림자: 카드 hover(OrderCard :29) 새 값, ViewSwitch 쉬는 상태 shadow-sm
- [ ] "도장은 한 번": 잉크색이 운행 띠 · 카드마다 지원 버튼 · 건수 · 업체명 링크 · 현재 쪽 번호에 동시에
- [ ] 운행 상태 아이콘 animate-ping(:259) 끝없이 → 아래 움직임 규칙 결정 따라 (보일 때만 + 일시정지)

### 기사 요청 상세 `pages/driver/OpenRequestDetailPage.jsx` (11-09 audit)
- [x] (11-11 P3-3 화면, 8.2 #4: 버튼 글자 그대로 + slate-200/600, 이유는 버튼 밖 한 줄) 아래 바 수락 버튼 비활성 모양: 흰 글자 + indigo-300 = 약 2:1 → "이미 배차된 요청이에요" 같은 이유 문구가 안 읽힘. 읽히는 비활성 색(예: slate 바탕 + slate-700 글자)으로
- [x] (11-11 B가 상단을 화주 부품으로 다시 만들면서 km당은 운송비 칸 slate-600 한 줄로) km당 요금(:87) indigo-700 → slate-700 ("도장은 한 번", 잉크는 수락 버튼만)
- [x] (11-11 P3-3 화면) (11-10 P3-2 뒤) `eligibility`에 `licenseValid` · `scheduleConflict` · `pickupPassed` · `blockedReason` · `canApply` 추가됨. 지금 화면은 면허 만료 · 일정 겹침 · 상차 지남 · 3건 초과일 때 "지금은 수락할 수 없어요"(:121)만 보임 → `blockedReason`을 버튼 밖 한 줄로 (기사 공고 상세 다시 만들 때)

### 기사 진행 중 `pages/driver/OngoingPage.jsx` (11-09 audit)
- [ ] 카드마다 단계 표시에 animate-ping · pulse · step-flow · step-dots + 머리 "실시간" 점 ping → 카드 3개면 동시에 약 13개. 지금 단계 하나만 움직이게 — 아래 움직임 규칙 결정과 같이 (quieter)

### 기사 운송 내역 `pages/driver/MyAssignmentsPage.jsx` (11-09 audit)
- [ ] "진행 중 화면에서 처리하기"(:200) 버튼을 클래스로 직접 만듦 → `Button`

### 기사 차량 · 내 정보 `pages/driver/VehiclesPage.jsx` (11-10 audit)
- [x] (11-10 A-3, `buttonClass` · 차량 등록은 lg 48px) 링크를 클래스로 직접 만듦: "차량 등록"(:232 근처 `registerBtn`, 빈 화면 :265), "인증 정보 / 인증하기"(:328) → `Button` 링크형 공통 스타일
- [x] (11-10 A-3, Segment `labelClassName`) 상태 Segment 이름을 `[&>p]:text-[13px]…` 선택자로 덮어씀(:316) → Segment에 작은 이름 옵션
- [x] (11-10 A-3) 임의 글자 크기 12.5 → 13px (13px 줄은 2.3 라벨 단계라 그대로)
- [x] (11-10 A-3) "지금 운행 중" 점은 규칙의 예외로 첫 차 하나만 퍼짐, 나머지는 정지
- [x] (11-10 A-3, 간격 24px 그대로) 코드 정리: 불러온 뒤 맨 위 `<Alert live />`(Content 안)는 늘 비어 있음(불러오기 오류는 Content 전에만 뜸) → 빈 `mb-4` 칸만 남기거나 지우기

### 기사 차량 등록 `pages/driver/VehicleRegisterPage.jsx` · `components/trucks/GarageShowcase.jsx` (11-10 audit)
- [x] (11-10 A-3, 영업용 노란 판 · 그 밖 흰 판) 차고 번호판(GarageShowcase `Plate` :153)이 늘 영업용 노란색 → 폼 미리보기는 "자가용 번호판이에요"라고 하는데 차고는 노란 판. 자가용이면 흰 판으로 할지 · 미완성/자가용이면 번호판을 안 보일지 결정 (원칙 5)
- [x] (11-10 A-3, "내 차고" · Spec 라벨 대문자 · 자간 제거) 차고 머리 "My Garage"(:132, 영어 대문자 · 넓은 자간) → 한국어 문구로 (UI 언어 한국어, AI 티)
- [x] (11-10 A-3, `labelClassName`) 차종 Segment 이름을 `[&>p]:text-sm [&>p]:font-medium`(:127 근처)로 덮어씀 → 톤수 라벨과 같은 공통 이름 모양 (차량 화면 Segment 덮어쓰기와 같이)
- [x] (11-10 A-3, `buttonClass(outline, lg)`) 취소 링크(:160 근처)를 클래스로 직접 만듦 → `Button` 링크형 (차량 화면 링크들과 같이)
- [x] 차고 반복 움직임 5초 안에 끝남 → 11-10 규칙(2.6)에 맞음, 그대로 (6초 뒤 0개 측정)
- [ ] 제출 버튼이 `className="h-12 px-7 text-[16px]"`로 크기를 덮어씀 (lg와 거의 같고 좌우 여백만 다름) → 나중 polish 때 `size="lg"`만

### 팀과 정할 것 (팀원 시안 양식 · 백엔드 데이터 없음)
- [ ] (11-12 B 다중 차량 모집 `c844aab` 들어옴 → 아직 늘 같은 값인지 다시 확인) 목록 보기 모집 현황 "0 / 1대 확정" + 막대(OrderTable :63, :143) — 백엔드에 모집 대수 없음 → 늘 같은 값
- [ ] "회사 차량 제공" 칩은 늘 빈 결과, "차량 지참" 칩은 "전체"와 같음(:150, :245) → 데이터 생길 때까지 숨길지
- [ ] 공고 제목 "○○ 운송 기사 모집"은 화물 종류로 만든 문장인데 가장 큰 링크 · 검색창 이름 "제목 · 업체명" — 백엔드에 공고 제목 없음 (아래 4번 백엔드 목록과 같은 건)

### 11-10 A-2 (공통 부품) 뒤 남은 것
- 참고: 11-10 `ui.jsx`에 `buttonClass(variant, size)` 추가 → "링크를 버튼 클래스로 손으로 복사함" 항목(화주 내 정보, 인증 승인 화면, 차량 화면, 차량 등록 취소, 운송 내역 "진행 중 화면에서 처리하기")은 `<Link className={buttonClass(...)}>`로 정리
- [ ] 끝없는 반복 움직임이 남은 곳 (design.md 2.6 · 8.2 #2, 헤드리스 3초 뒤 측정):
  - ✅ (11-10 A-3) `components/trucks/VehicleScene.jsx` → 처음 · 상태 바뀔 때 한 번(2초 안)만. 차량 화면 무한 반복 9 → 1("지금 운행 중")
  - `components/company/ShipmentViews.jsx` :55 ping ×3, :95 pulse → B (요청 목록 다시 만들 때)
  - `RequestDetailPage.jsx` ping ×2 · pulse · step-flow · step-dots, `OngoingPage.jsx`, `OpenRequestListPage.jsx:306` ping → B
  - 그대로 둠: `VerifyParts.jsx:186` 인증번호 칸 깜박이는 커서(입력 중 글자 커서 역할), 메인(공개 화면 규칙)
- [ ] 회색 글자 대비: `RequestListPage.jsx` :171 · :221 (axe 1건) → B
- [ ] 상태 아이콘 "바뀐 순간 한 번" 재생은 실제 상태 변경으로는 아직 브라우저 확인 못 함 (클래스 수동으로만 확인) → P3 · P4에서 상태가 바뀌는 화면 만들 때 확인
- [ ] 앱 화면 안의 남은 `rounded-xl` · `rounded-2xl`: 화면 파일 · OrderCard · ShipmentViews → A-3 / B 화면별

### design.md 규칙 자체를 다시 정할 것
- [x] 판 모서리 → 11-10 결정: 앱 화면 6 · 8px만, 12px 이상은 공개 화면만 (design.md 2.4 · 8.2 #1). 코드는 A-2 공통 부품 단계
- [x] 반복 움직임 → 11-10 결정: 앱 화면은 끝없는 반복 없음, 상태가 바뀐 순간 한 번만, "지금 운행 중" 하나만 예외 (design.md 2.6 · 8.2 #2). 코드는 A-2
- [x] 회색 바탕 위 글자 → 11-10 결정: 보조 글자 기본 slate-600, slate-500은 흰 판 위 짧은 메타만 (design.md 2.1 · 8.2 #3). 코드는 A-2 (아래 3번 대비 항목들)
- [x] 비활성 버튼 색 → 11-10 결정: slate-200 바탕 + slate-600 글자, 이유는 버튼 밖 한 줄 (design.md 2.1 · 3.5 · 8.2 #4). 코드는 A-2
- [x] 362줄 차량 · 내 정보 문구 → 지금 화면에 맞게 고침 (11-10)
- [x] `FOCUS_IN` 규칙 → design.md 2.6에 적음 (11-10)

---

## 1-1. 다음 화면 audit 때 같이 볼 것

- [x] 기사 `VehicleRegisterPage.jsx` 톤수 버튼 8개 방향키 → 11-10 harden에서 `useRadioKeys` 적용

- [x] 기사 `driver/VerifyPage.jsx` (11-10 harden 완료): 화주 인증과 같은 문제 — 오류 Alert를 aria-live div로 감쌈(:217, 이중 읽힘), `go()`·제출 뒤 `scrollTo smooth`(:66, :121, 움직임 줄이기 무시 · 실패 시 오류가 화면 밖), 불러오기 실패 복구, 제출 disabled → busy. 11-09 화주 인증 harden 방식 그대로 가져오기 (VerifyParts 공통 부분은 그때 이미 고침). 추가로 결과 화면이 열릴 때 · [고쳐서 다시 신청하기] 누를 때 `focusTitle()` 호출 두 줄 (VerifyShell에 있음)

## 2. 모바일 (adapt)

- [ ] **기사 화면 누르는 영역 44px 미달**(제품 규칙): 카드·목록 전환 ViewSwitch 32px(공통), 운행 상태 스위치 32px(:273), 정렬 Dropdown 36px, 목록 보기 버튼 36px(OrderTable :98), "내 차로 지원 가능한 것만" 줄 약 22px(:203, WCAG 2.5.8 24px도 미달 가능)
- [ ] 기사 요청 상세: 뒤로 가기 링크(:72) 약 22px, 조건 해결 링크(:132, :134) 약 22px → `min-h-11 inline-flex items-center`. 공통 `MapLink`(ui.jsx) 36px → h-11 (운행 중 화면도 같이 고쳐짐)
- [ ] 기사 요청 상세: 아래 바 `bottom-16`(:147)이 안전 영역 무시 → `bottom-[calc(4rem+env(safe-area-inset-bottom))]` (지금은 viewport-fit=cover가 없어 안 보임)
- [ ] 기사 진행 중: 길찾기(MapLink) · 전화(:215) 36px, 새로고침(:111) · 배차 취소(:187) 글자 버튼 약 20px → 44px. 배차 취소는 보조 버튼으로
- [ ] 기사 진행 중: 360px 요약 띠(:266) 칸 약 124px라 "다음 일정"이 말줄임으로 잘림 → 줄바꿈 허용 또는 다음 일정만 한 줄 전체
- [ ] 기사 운송 내역: 휴대폰에서 줄을 펼칠 수 있다는 표시 없음(화살표 :159 `hidden sm:block`, PageHead 설명도 휴대폰에서 숨김 ui.jsx :337)
- [ ] 기사 운송 내역: 640~1023px에서 경로 칸 약 90px(:142 고정 폭 합 약 518px), 펼친 상세 들여쓰기는 11-10에 없앰(왼쪽 맞춤) → 남은 건 경로 칸 폭. 줄 짜임새를 lg부터
- [ ] 기사 운송 내역: "진행 중 화면에서 처리하기" h-10(:200), 공통 Pagination 버튼 40px → 44px
- [ ] **공통 `Segment` 버튼 h-10(40px, ui.jsx :591)** → 기사 화면은 44px. `size` 옵션 또는 기사 화면만 h-11 (차량 상태 바꾸기 · 요청 등록 등 모든 Segment에 걸림)
- [ ] 기사 차량: "인증 정보 / 인증하기" 링크 h-10(:328), "검증하기" h-9(:298) → 44px
- [ ] 기사 차량: 휴대폰에서 운행 기록 칸 · "지금 운행 중" 링크가 안 보임(`hidden md:block`, :309 근처) → 줄 아래 한 줄 요약("11월 3건 · ₩…") + 진행 중 링크
- [ ] 기사 차량 등록: 휴대폰에서 차고 미리보기(약 225px) + 정보줄(약 195px)이 폼 위에 있어 번호 입력칸이 첫 화면 밖 + autoFocus로 키보드까지 올라옴 → 미리보기를 폼 아래로 / 작게, 휴대폰에선 autoFocus 빼기
- [ ] 기사 인증(공통 VerifyParts): [이전] 버튼 h-10(40px, VerifyShell), PhoneVerify [번호 바꾸기] · [다시 받기] · [채우기] 글자 버튼 약 20px, DemoFill 예시 버튼 약 36px → 누르는 영역 44px (보이는 크기는 그대로 둬도 됨)
- [ ] 기사 운송 공고: 360px 머리 줄 — 640px 미만에서도 운행 띠가 제목 오른쪽(:162), 아이콘·제목·띠·스위치가 한 줄

- [ ] 공통 `INPUT` 글자 14px → 휴대폰 16px (아이폰 확대 방지)
- [ ] 일시정지 버튼(`PauseToggle`) 36px → 44px
- [ ] 메인 "카드에 마우스를 올려 보세요" 터치 문구
- [ ] 로그인 회원가입 링크 · 헤더 로그인 링크 터치 영역, 비밀번호 보기 버튼
- [ ] 회원가입 autoComplete · `type="tel"`, PublicHeader 넣기
- [ ] 대시보드: 1024~1200px에서 "이번 달 운송비" 7자리 금액 잘림 (글자 138px > 칸 128px, :113 · :128)
- [ ] 대시보드: 휴대폰 줄 목록 번호 칸 `w-6` 고정(:200) → 네 자리 넘으면 아랫줄 `pl-9` 들여쓰기와 어긋남
- [ ] 요청 목록: 기간 선택 · 보기 전환 · 행 버튼 높이 32~36px
- [ ] 요청 목록: 1024~1279px 줄 목록 한 줄이 약 400px로 김 → 이 폭에선 카드 보기를 기본으로 할지
- [ ] 요청 상세: 시각 세 칸 `w-[176px]` 고정(:274) + `grid-cols-3`(:244) → 360px 가로 스크롤. `xl:w-[176px]`, `grid-cols-1 sm:grid-cols-3`
- [ ] 요청 등록: 1024px 미만 아래 고정 바에 총액만 있고 항목별 금액(feeRows) 없음 → "항목 보기" 펼침 또는 3단계 판 아래에 같은 dl ("공식도 공개" 원칙)
- [ ] 요청 등록: 아래 고정 바(:195) 안전 영역 여백 `pb-[env(safe-area-inset-bottom)]`
- [ ] 내 정보: 휴대폰에서 좌우 여백이 탭 16 / InfoRow 20 / PanelHead·폼 24px로 제각각 → `px-5 sm:px-6`로 통일
- [ ] 내 정보: 연락처 칸 `type="tel"` · `autoComplete="tel"` · `maxLength={13}` (회원가입과 같이)
- [ ] 요청 목록: 360px에서 머리 줄(아이콘 56px + 제목 + 건수 + "운송 요청하기") 빠듯, 제목 줄바꿈/말줄임 없음

---

## 3. design.md 8.1 남은 코드 수정

- [ ] 정보 글자 `slate-400` → `slate-500` (장식 아이콘 제외). 화면마다 harden 때 지우는 중 — ✅ 대시보드, 요청 목록, 기사 차량(11-10). 남은 곳: `OrderCard.jsx` 등 기사 화면 돌 때
- [ ] **회색 바탕 위 slate-500 = 4.41:1 (AA 미달, axe 실측)**: 페이지 바탕 `--color-page #F5F6FA` 위의 slate-500 글자. 흰 판 위에선 4.76:1로 통과라 지금까지 놓침. 확인된 곳: 공통 `PageHead` 묶음 이름(ui.jsx :327, 모든 화면 "계정" 등), 개인 화주 내 정보 카드 아래 "이름을 바꿔야 하면…"·"고객센터 번호는 준비 중이에요" 줄. → 바탕 위 글자는 slate-600으로. design.md 2.1 대비 규칙에 "바탕 위/흰 판 위" 구분 추가. axe 전체 실측(0번) 때 다른 화면도 같이 찾기
- [x] (11-10 A-2, 칩 · ViewSwitch slate-600) slate-500 글자 + slate-100 바탕 대비 미달(axe): 인증 화면 "시연용" 칩(VerifyParts `DemoFill` · 인증번호 예시 줄, 4.34:1 → slate-600, 11-10 기사 인증 axe에서 다시 잡힘), ViewSwitch 안 고른 버튼(공통) → 위 바탕 대비 항목과 같이
- [x] (11-10 A-2, 아래 탭바 "기사 아래 메뉴") axe landmark-unique(1920·1366, 기사 레이아웃): `DriverLayout.jsx` nav 두 개가 둘 다 aria-label "기사 메뉴"(:69 사이드바, :124 아래 탭바) → 이름 구분. 어느 랜드마크가 겹치는지 axe 전체 실측 때 확인
- [ ] aria-live로 감싼 Alert 이중 읽힘: ✅ VerifyPage 2곳(화주 11-09, 기사 11-10 harden), OpenRequestListPage(11-09 harden), ✅ VehiclesPage(11-10 harden) — 그 화면 audit 때 확인 (MyInfoPage는 11-09 harden에 넣음)

---

## 4. 백엔드 필요 (팀과 논의, 프론트에서 안 고침)

- 서버 검증 오류에 칸 이름이 없음 → 프론트가 문구 단어로 칸을 찾는 중(`SignupPage.jsx` `SERVER_FIELD`). 백엔드 문구가 바뀌면 이 목록도 같이 고쳐야 함. 기사 인증 신청(③) 서버 오류는 아직 맨 아래 Alert 하나 — 칸 이름이 오거나 `LineField`에 오류 옵션을 만들 때 칸에 연결 (11-10 audit)
- 공고 제목 · 모집 대수 · 상하차 방법 · 결제 조건 · 혼적/독차 · 하차 기한, 실시간 위치, 인수증 사진, 정산 · 세금계산서
- `User.changeContact`의 `phoneVerifiedAt`, `application.properties` 비밀값 커밋
- ✅ (11-11 P3-4 차량 행 잠금 + 잠근 뒤 다시 검사, 11-12 T5 경주 5 "회사 차 넘김"으로 확인) (P3 T5에서) 회사 차 하나를 기사 여럿이 쓸 때 동시 수락 · 선정 → 지금은 기사 행만 잠가서 같은 트럭이 둘 다 통과할 수 있음. 고른 차량 행도 잠그고(요청 → 기사 → 차량 순) 이중 배차 다시 확인 (`EligibilityService.pickVehicle`)

## 5. 그 밖 보류

- 차고 윙바디 날개 열림, 메인 차량 카드 사진 위 연출, 운행 중 띠 경로 잘림, `public/story/video/*` 정리, README
- 색 실험(로열 퍼플 / 커피) 보류 — 지금은 인디고(E안)

## 6. 11-12 P3 마무리 뒤 남은 것 (다른 파트 · 팀과 정할 것)

P3-1~6 · T3 · T5는 끝 (`docs/기획/2차_내용.md` 5번 메모). 아래는 그때 찾은 것.

- [ ] **수락 대기(`PENDING`) 배차 자동 만료 없음**: 선정 · 직접 배차 뒤 기사가 답 안 하면 상차 시각이 지나도 그대로. 기사는 수락하면 400(상차 지남), 거절은 가능. 스케줄러로 끝낼지 팀과 정할 것 (P3 · P5 스케줄러 참고)
- [ ] **정기 제안 휴대폰 진입 없음** (khm · D): "정기 제안" 메뉴는 `desktopOnly`(아래 탭바 5칸), `RECURRING_OFFER` 알림은 `/driver/open/{id}`로 감 → 상세엔 "정기 제안에서 수락 · 거절해 주세요"만. 알림을 `/driver/offers`로 보내거나 상세에 링크
- [ ] 정기 제안 미리보기 문구: 화주 지원자 목록 · 배차 가능 기사에 "우선 기사 응답 대기" 이유가 안 나옴 (남은 행이 제안 걸린 행뿐일 때). 여러 대 묶음에서 슬롯 1 상세가 다른 기사에게 "막힘"으로 보임 (지원하면 슬롯 2로 감)
- [ ] **REQUESTER에게도 [선정] · [거절] 버튼이 보임** (누르면 서버 403): 화면이 회사 역할을 모름 — `/me`에 역할 없음 (A와)
- [ ] 화주 요청 상세 권한 (B): `ShipmentServiceImpl.getOwnedShipment`가 보낸 사람 본인만 → 같은 회사 `DISPATCHER`가 남이 올린 요청을 못 엶 (P3 선정 · 취소 API는 허용)
- [ ] 화주 상세 응답 (B): 배차 `PENDING`(기사 수락 전)에도 `AssignmentInfo.driverPhone`이 내려감 → 화면에서만 숨김. `requestType` 없음 → 화면은 `companyName != null`로 회사 요청 판단
- [ ] 새 색 (B): 기사 공고 상세 경유 표시 `violet-50/700`, 모집 막대 `accent-violet-600` → design.md 8.2 "새 색 금지"에 맞추기
- [ ] 끝없는 움직임: 기사 진행 중 단계 표시 `animate-ping` · `pulse`(위 "기사 진행 중" 항목과 같은 건), 화주 상세 Timeline · "업데이트" ping — 8.2 #2 공통 부품 단계
- [ ] 테스트 (D): `P6NotificationTests` "두 번 읽음" 실패 — 응답 `readAt`이 나노초(윈도우 100ns), DB는 µs → `truncatedTo(MICROS)`
- [ ] 테스트 (A): `P3VehicleTests`가 `경기56바7890`을 최직영으로 등록하고 INACTIVE로 남김 → 순서에 따라 다른 테스트 409. T3는 조건부로 지우는 중
- [x] P3 테스트 한 줄: "취소 → 재지원 → **다른 트럭으로** 선정" (나머지는 있음) → 11-13 `AssignmentCancelServiceTest`
- [ ] M2 남은 것: 면허 만료 30일 전 안내 · `LICENSE_EXPIRING` 알림 · `RENEWAL` 재신청 (P1 · P6과)

## 7. 11-13 고객 조사 · 화면 점검에서 나온 버그 (디자인 개편 뒤 맨 마지막에 한꺼번에)

근거: `research/고객조사_화주_기사_2026-11.md` 7번 (mock API, 기사 360×780 / 화주 1440×900 측정). 개편으로 화면이 바뀌면 다시 확인하고, 남은 것만 고침.

- [ ] 기사 요청 상세 "도착 예상" 시각이 9시간 이르게 나옴: `pages/driver/OpenRequestDetailPage.jsx` 455~459줄에서 UTC `toISOString()` 문자열을 그대로 `dateTime()`에 넘김 → 한국 시각으로 변환 (P3)
- [ ] 360px에서 기사 요청 상세 섹션 폭 598px → 오른쪽 잘림 (운송 온도 · 결제 방식 안 보임) (P3)
- [ ] 기사 요청 찾기 360px: "운행 중 · 새 요청 받는 중" 배너가 제목을 덮고 11px 넘침 (P3)
- [ ] 기사 정산 "받은 돈 (이 쪽)" = 현재 페이지 합계 → 기간(이번 달) 합계로 (D · `pages/driver/SettlementsPage.jsx`)

