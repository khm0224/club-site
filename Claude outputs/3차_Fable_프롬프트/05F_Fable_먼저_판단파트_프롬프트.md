# 05F. Fable 5.2 먼저: 03 경로 최적화 판단 + 02 보안 설계 (근거 자료 없이 가능한 핵심)

## 순서 (바뀜)
**05F (Fable, 지금)** → 05A (Opus, 근거 모으기) → 05B (Fable 또는 Opus, 02 · 03 마무리 + 회의 요약) → 04 보완 (금요일 PC 연결될 때)

## 돌리기 전에
1. GitHub Desktop **Fetch → Pull** (`origin/ggm-ver04-Algorithm` 브랜치가 받아져야 B파트가 정확함)
2. `/model` → **Fable 5.2**, **새 세션**에 아래 블록 통째로
3. 끊기면 `/resume` → 그 대화 → `Continue from your notes file. Do not re-read files already in the notes.`
4. 보안 파트에서 안전장치로 멈추면: 파일 1(경로)만 받고, 파일 2는 05A · 05B에서 Opus가 씀

```
You are the PLANNER for two focused parts of the phase-3 plan. Write exactly two files in Claude outputs/3차_초안/ and nothing else, saving file 1 before starting file 2:
  (1) 03_최적화_B_경로.md   (2) 02_보안_설계.md
Never modify 01_추가기능.md.

Context: "화물잇다" matches shippers (화주) with cargo-truck drivers (기사). Phase 2 is finished and merged to `dev`. Phase 3 is about FINISHING QUALITY (완성도), not piling on features. The team will discuss these drafts before implementing. Repo root = current folder, branch `dev`. backend/ = Spring Boot 4.1.2, Java 21, JPA, ddl-auto=validate, PostgreSQL (shared Supabase DB). frontend/ = React 19 + Vite. Team parts: A(khm) = P1 member/verification, P3-7·8, P5 recurring / B(RedMercenary) = P2 request registration, round trip / C(me) = P3 matching + frontend & design / D(JinHeon) = P6 notifications, P4 trip execution. Scope rules: docs/기획/운송시나리오.md. Any DB change = new ver19 file + team agreement.

STEP 0 - SKILLS: use verification-before-completion if available (do NOT install anything; if missing, note it and continue). Before calling a file done, spot-check at least 10 file:line citations.

Rules:
1. READ-ONLY except the two output files. No git write commands (no fetch/pull/checkout). No database, no servers, no requests to servers. No subagents.
2. Read every MUST READ file fully yourself. Keep a notes file outside the repo; after compaction or resume, continue from it.
3. Every claim about code cites file:line. Unverified = "확인 못 함". No invented numbers; external facts only via web search with link + date (max 5 searches).
4. Security is a DEFENSIVE design review of our own code: risks and fixes only - no exploit code, no attack payloads.
5. Plain, short Korean in documents; reply to me in English.
6. Favor finishing existing flows over new features. P0 = 시연 · 실사용에 없으면 안 됨, P1 = 완성도가 크게 오름, P2 = 시간 남으면. Keep P0 short.

Template (both files, exactly these sections):
0. 한 줄 요약 / 1. 지금 상태 (file:line) / 2. 제안 목록 표: ID | 항목 | 왜 (문제 · 근거) | 할 일 | DB 변경 (ver19?) | 크기 S/M/L | 우선순위 | 담당 파트 제안 | 다른 문서 연결 / 3. 항목별 상세 (P0 · P1만): 지금 → 바꾼 뒤, 화면 · API · DB 영향, 테스트 방법, 위험 / 4. 안 할 것 · 미룰 것 / 5. 회의에서 정할 질문 (선택지 2~3개 + 추천과 이유) / 6. 다른 문서로 넘길 것 / 7. 근거 · 출처 / 8. 읽은 파일 · 쓴 스킬 (MUST READ list marked 읽음/못 읽음 with reason, spot-check count)

=== FILE 1: 03_최적화_B_경로.md (배차 · 경로 최적화만; 서비스 성능은 나중에 따로) ===
MUST READ FULLY:
- db/최적화_경로_알고리즘/ (both docs)
- branch origin/ggm-ver04-Algorithm: `git branch -a`; if present, `git diff --stat origin/dev...origin/ggm-ver04-Algorithm` and `git show origin/ggm-ver04-Algorithm:<path>` for every added file; if absent, write "확인 못 함 (브랜치 없음)"
- frontend/src/utils/cargoPlan.js
- backend/src/main/java/com/bootcamp/backend/request/service/ShipmentServiceImpl.java and FeeCalculator.java
- Claude outputs/3차_초안/01_추가기능.md sections 2, 3 (B1 거리 entry), 6
- docs/기획/2차_내용.md section 10 table, docs/기획/운송시나리오.md
Notes: the optimization docs and branch are B's FUTURE DRAFTS, not decided rules. Phase 2 decided: no vehicle-combination optimization; round trip and requests with a stop = 1 truck; vehicle recommendation is rule-based.
In section 1 describe neutrally what the drafts/branch compute (inputs, outputs, tests) and what the current rule-based logic does. In section 2 compare at least three options - (가) 3차에 안 함, (나) 가장 작은 한 걸음, (다) 초안대로 - with effect, prerequisites (e.g. road distance from 01 B1), DB/API/screen impact, size and risk, then recommend one. Section 3 = the recommended option in detail, including how to test.
At the top add: "이 파일은 03 최적화의 B파트. A파트(서비스 성능)는 05A 근거 자료 뒤 03_최적화.md에서 합침".

=== FILE 2: 02_보안_설계.md (판단이 필요한 보안 설계만) ===
At the top add: "API 하나하나의 권한 점검은 이 파일에 없음. 05A 근거 자료 뒤 02_보안.md에서 합침".
MUST READ FULLY:
- docs/보안/보안.md, docs/보안/로그인_쿠키.md
- Claude outputs/3차_초안/01_추가기능.md sections 2, 3 (A1 이미지, B1 거리, C1 신고 entries), 6
- backend/src/main/resources/application.properties, backend/build.gradle
- backend config/WebConfig.java and every class under backend/src/main/java/com/bootcamp/backend/common/security/ and the security configuration class (find it with grep "SecurityFilterChain")
- the User entity, the login / token issuing service, and every place that reads users.status or token_version (grep, then read those files fully)
Cover, with file:line:
1. 이미지 업로드 보안 설계 (01 A1): storage location (public vs private), type/size checks, file naming and paths, how images are served (/uploads/** vs the /api cookie scope 01 found), who may see license/business documents, deletion on withdrawal.
2. 신고 · 제재 보안 (01 C1): what happens on suspension to login, existing tokens (token_version) and in-progress shipments/settlements; admin role checks; stopping false or spam reports; audit records.
3. 운임 · 거리 신뢰 (01 B1): which values the server must recompute, what to do when the client value differs.
4. 비밀값 · 배포 전 정리: defaults committed in application.properties (write secret values as "(값 있음, 가림)"), how to check whether the repo is public and what to rotate if it is, CORS, forward-headers, show-sql.
5. 남용 방지 설계: attempt limits for login, password reset, SMS verification and reports.
Severity 높음/중간/낮음 per item with fix direction; 높음 → P0.

FINAL REPLY (English, short): the two paths, top 3 items of each file, spot-check counts, anything 확인 못 함 (especially whether the ggm-ver04-Algorithm branch was available).
```
