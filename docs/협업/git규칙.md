# Git 규칙 (2차 개발)

> **읽는 사람**: 2차를 같이 만드는 조원 4명
> **한 줄 요약**: `dev`에서 내 브랜치를 따서 작업 → PR → 1명 승인 → **Squash merge**. `main` · `dev`에는 직접 push 하지 않습니다.
> 방식은 업계에서 가장 많이 쓰는 조합입니다: **GitHub Flow**(기능 브랜치 + PR) + 통합 브랜치 `dev` + **Conventional Commits**(커밋 메시지 형식)

---

## 1. 브랜치

```
main ─────────────●───────────────────────●──────▶  발표 · 배포용 (안정된 것만)
                  ▲ 단계가 끝나면 dev → main
dev  ──●──●──●──●─┴──●──●──●──●──●──●──●──┴──────▶  2차 통합 (항상 서버가 켜지는 상태)
        ▲  ▲  ▲         ▲
        │  │  └ feature/p3-apply-select   (C)
        │  └── feature/p2-shipment-form   (B)
        └───── feature/p1-logout          (A)
```

| 브랜치 | 용도 | 누가 · 어떻게 |
|---|---|---|
| `main` | 발표 · 배포용. 언제 받아도 시연이 되는 상태 | 단계가 끝날 때 `dev` → `main` PR (팀 합의 후) |
| `dev` | 2차 통합 브랜치. **언제 받아도 서버가 켜지고 테스트가 통과**해야 함 | PR 로만 합침 |
| `feature/…` 등 | 내 작업. 하루~사흘 안에 끝낼 크기 | 각자 만들고, 합치면 지움 |

### 브랜치 이름: `종류/파트-내용` (영어 소문자, 단어는 `-`)

| 종류 | 언제 | 예 |
|---|---|---|
| `feature/` | 새 기능 | `feature/p2-address-picker`, `feature/p6-notification-bell` |
| `fix/` | 버그 고침 | `fix/p3-double-apply` |
| `refactor/` | 동작은 같고 구조만 바꿈 | `refactor/p4-assignment-service` |
| `docs/` | 문서만 | `docs/postman-p1` |
| `db/` | DB 구조 변경 (ver19 등, 5번 규칙) | `db/ver19-settlement-period` |

- 파트 번호(`p0`~`p6`)를 넣으면 누구 작업인지 바로 보입니다.
- 1차 때 쓰던 `ver2` · `test` · `test01` · `khm` 브랜치는 `dev` 에 합친 뒤 새로 쓰지 않습니다.

---

## 2. 작업 순서 (매번 이대로)

```bash
# 1) 최신 dev 에서 내 브랜치 만들기
git switch dev
git pull
git switch -c feature/p2-shipment-form

# 2) 작업 → 작게 자주 커밋 (3번 형식)
git add -p                # 바뀐 부분을 보면서 골라 담기 (git add . 보다 안전)
git commit -m "feat(p2): 운송 요청 등록 규칙 검사 추가"

# 3) 하루에 한 번 + PR 올리기 전: 최신 dev 를 내 브랜치 위로 가져오기
git fetch
git rebase origin/dev     # 충돌 나면 고치고 git add → git rebase --continue
                          # (rebase 가 어려우면 git merge origin/dev 도 괜찮음)

# 4) 올리고 GitHub 에서 PR 만들기 (base: dev)
git push -u origin feature/p2-shipment-form
#    rebase 뒤 다시 올릴 때만: git push --force-with-lease  (내 브랜치에서만!)

# 5) 승인 → Squash and merge → 브랜치 삭제 → 다음 작업은 1)부터
```

### 지킬 것
- **`main` · `dev` 에 직접 push 금지.** 반드시 PR (GitHub 설정으로 막아 둠, 7번)
- **강제 push(`--force`)는 내 브랜치에서만**, 그것도 `--force-with-lease` 로. 남이 쓰는 브랜치는 절대 X
- **PR 하나 = 일 하나.** 변경 400줄 안팎을 넘으면 나눕니다 (리뷰가 가능한 크기)
- 브랜치를 오래 끌지 않기 (사흘 넘으면 충돌이 커짐). 덜 끝났어도 서버가 켜지는 단위로 먼저 합쳐도 됨
- 아침에 작업 시작 전 `git pull` (dev) — 다른 사람 변경을 먼저 받기

---

## 3. 커밋 메시지 (Conventional Commits)

```
종류(범위): 무엇을 했는지 (한글, 50자 안쪽, 마침표 없이)

(선택) 본문: 왜 바꿨는지, 무엇에 영향이 있는지. 한 줄 띄우고 씀
(선택) 관련 문서: 2차_내용 P2-2 #3
```

| 종류 | 언제 | 예 |
|---|---|---|
| `feat` | 새 기능 | `feat(p3): 지원서 선정 시 배차 생성` |
| `fix` | 버그 고침 | `fix(p1): 로그아웃 후 이전 토큰이 통과되는 문제` |
| `refactor` | 동작 그대로, 구조만 | `refactor(p4): 운행 단계 검사를 엔티티로 이동` |
| `test` | 테스트만 | `test(p2): 톤수 목록 밖 값 거절 테스트` |
| `docs` | 문서만 | `docs: postman 테스트에 P1 단계 추가` |
| `style` | 화면 모양 · 코드 정렬 (동작 변화 없음) | `style(front): 상태 배지 간격 조정` |
| `perf` | 속도 개선 | `perf(front): 목록 이미지 늦게 불러오기` |
| `chore` | 설정 · 의존성 · 정리 | `chore: 안 쓰는 이미지 삭제` |
| `db` | DB 구조 (DBML · SQL · 시드) | `db: ver19 정산 주기 칸 추가` |

- **범위**는 파트(`p0`~`p6`) 또는 `front` · `back`. 둘 다 바꾸면 파트만
- 1차에 쓰던 `[feat] 설명` 과 종류 이름은 같습니다 → 앞부분만 `feat(p2): ` 모양으로 바꾸면 됨
- 커밋은 작게: "되는 상태" 하나마다 한 번. `1`, `수정`, `md 수정` 같은 메시지는 쓰지 않습니다 (나중에 무엇을 바꿨는지 못 찾음)
- Squash merge 라서 PR 안의 작은 커밋들은 합칠 때 하나로 뭉쳐집니다 → **PR 제목이 최종 커밋 메시지**가 되므로 PR 제목도 위 형식으로

---

## 4. PR (Pull Request)

- **base 는 `dev`**, 제목은 3번 커밋 형식 (`feat(p2): 운송 요청 등록 화면 개편`)
- 본문은 양식([.github/pull_request_template.md](../../.github/pull_request_template.md))이 자동으로 뜸 → 빈칸 채우기
- **올리기 전에 내 컴퓨터에서 확인** (CI 가 아직 없으므로 각자):
  - 백엔드를 바꿨으면 `backend` 에서 `./gradlew test` 통과 (내장 DB 로 ver18 + validate 까지 확인)
  - 프론트를 바꿨으면 `frontend` 에서 `npm run lint` · `npm run build` 통과
  - 화면을 바꿨으면 캡처 1장 첨부
- **리뷰어 1명 이상 승인** 후 합침. 리뷰어는 그 PR 이 건드린 공유 파일의 주인(6번) 우선
- 리뷰는 **하루 안에**. 늦어지면 다른 사람이 막힘
- 합치는 버튼은 **Squash and merge** (커밋 기록이 PR 하나 = 한 줄로 깔끔)
- 합친 뒤 **브랜치 삭제** (GitHub 버튼)

### 리뷰할 때 보는 것 (짧게)
1. 2차_내용 · 수정_단순의 규칙 · 오류 문구와 같은가
2. 상태를 바꾸는 곳에 **상태 이력(`StatusHistoryService`) 기록**이 같은 트랜잭션에 있는가
3. 남의 것을 건드리면 `403` (상세는 `404`) 인가 (4-4 T1)
4. 화면 라벨을 [format.js](../../frontend/src/utils/format.js) 가 아니라 화면에 직접 썼는가 (직접 쓰면 X)
5. 서버 로그에 `chk_…` · `ux_…` 제약 이름이 찍히는 흐름이 있는가 (= 서버 검사가 빠짐)

---

## 5. DB 구조를 바꿀 때 (`db/` 브랜치, 특히 조심)

공용 Supabase 하나를 4명이 같이 쓰므로, DB 구조 변경은 **모두에게 영향**이 갑니다.

1. 먼저 단톡에 "DB 바꿉니다 (무엇 · 왜)" 공유
2. DBML 을 새 버전 파일로 (`화물_ver19.dbml`) → SQL 다시 생성 (`db/화물_ver19.sql`) → 시드도 맞춤
3. 2차_내용 · 수정_단순 · ver18설명 같이 고침 (2차_내용 10번 끝 규칙)
4. `./gradlew test` 통과 확인 → PR (제목 `db: …`)
5. **합친 뒤에 한 사람이** Supabase 에 적용하고 단톡에 알림
- Supabase 화면에서 직접 칸을 추가 · 수정하지 않습니다 (SQL 파일과 DB 가 달라져서 `validate` 에서 서버가 안 켜짐)
- 시드 데이터가 테스트로 바뀌어도 괜찮음. 처음 상태가 필요하면 단톡에 알리고 다시 넣기

---

## 6. 같이 고치는 파일 (충돌 줄이기)

여러 파트가 같이 고치는 파일은 **주인**을 정하고, 남이 고칠 때는 주인을 리뷰어로 넣습니다.

| 파일 | 주인 | 메모 |
|---|---|---|
| [format.js](../../frontend/src/utils/format.js) (라벨 · 코드 표) | A | 라벨 추가는 각자 해도 되지만 리뷰어 = 주인 |
| `Shipment` 엔티티 · [RequestCreatePage](../../frontend/src/pages/company/RequestCreatePage.jsx) · `FeeCalculator` | B | |
| [RequestDetailPage](../../frontend/src/pages/company/RequestDetailPage.jsx) (화주 요청 상세) | B | 다른 파트는 **하위 컴포넌트 파일을 따로 만들어** 끼우기 (C: 지원자 목록, A: 정기 배송 버튼, D: 운행 진행 · 평가) |
| `ShipmentAssignment` 엔티티 · 배차 서비스 | C | 운행 단계 메서드(출발 · 상차 · 하차 · 완료 확인)는 D |
| `SecurityConfig` · JWT · `application.properties` | A | 허용 경로 추가는 PR 에 적고 A 리뷰 |
| `db/` 폴더 · DBML | 5번 규칙 | |

> 조원 이름이 정해지면 A~D 를 이름으로 바꿉니다.

---

## 7. GitHub 설정 (저장소 관리자가 한 번만)

**Settings → Branches → Add branch ruleset** (또는 Branch protection rule) 에서 `main` · `dev` 각각:
- [x] Require a pull request before merging → Required approvals: **1**
- [x] Block force pushes
- [x] Restrict deletions

**Settings → General → Pull Requests**:
- [x] Allow squash merging 만 켜고 나머지(merge commit · rebase merging)는 끔
- [x] Automatically delete head branches (합친 브랜치 자동 삭제)

---

## 8. 자주 쓰는 명령 · 막혔을 때

| 하고 싶은 것 | 명령 |
|---|---|
| 지금 상태 보기 | `git status` |
| 마지막 커밋 메시지만 고치기 (아직 push 전) | `git commit --amend` |
| 커밋 안 한 변경을 잠깐 치워 두기 | `git stash` → 나중에 `git stash pop` |
| 방금 커밋 취소 (변경은 남김, push 전) | `git reset --soft HEAD~1` |
| 파일 하나 변경 버리기 | `git restore 파일경로` |
| rebase 하다 꼬였을 때 처음으로 | `git rebase --abort` |
| 다른 사람 브랜치 받아 보기 | `git fetch` → `git switch 브랜치이름` |

- 충돌 표시(`<<<<<<<`)가 난 파일은 **둘 다 읽고** 맞는 쪽으로 고친 뒤 표시를 지움. 남의 코드를 모르면 그 사람에게 물어보기
- 줄바꿈(CRLF/LF) 경고는 [.gitattributes](../../.gitattributes) 가 자동으로 맞추므로 무시해도 됨
- 비밀번호 · 키: 지금은 테스트 기간이라 `application.properties` 에 있음. **배포 전에 환경변수로 옮기고 키를 새로 바꿈** (2차_내용 M3)
