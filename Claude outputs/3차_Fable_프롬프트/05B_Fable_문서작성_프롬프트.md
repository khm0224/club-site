# 05B. 02 보안 · 03 최적화 마무리 + 04 보완 + 00 회의 요약 (05F · 05A 다음)

- 모델: Fable 한도가 남으면 **Fable**, 부족하면 **Opus**로 돌려도 됨 (판단이 큰 부분은 05F에서 Fable이 이미 씀)

## 돌리기 전에
1. **05F(Fable) · 05A(Opus)가 끝나서** `02_보안_설계.md`, `03_최적화_B_경로.md`와 `Claude outputs/3차_초안/_근거/02_보안_근거.md`, `03_최적화_근거.md` 가 있어야 함
2. 금요일 PC의 `Claude outputs\3차_초안\04_디자인.md`를 이 PC 같은 자리에 옮겨 둠 (없으면 04 보완만 건너뜀)
3. Claude Code `/model` → **Fable 5.2**, **새 세션**에 아래 블록 통째로
4. 끊기면 `/resume` → 그 대화 → `Continue from your notes file. Do not re-read files already in the notes.`
5. Fable이 보안 문서 쓰다가 안전장치로 멈추면: 02만 Opus로 같은 블록의 PHASE B만 돌리고, Fable은 PHASE C부터 이어 감

```
You are the PLANNER. Another model already gathered the facts. Using them, write up to four files in Claude outputs/3차_초안/, in this order, saving each before starting the next:
  (1) 02_보안.md  (2) 03_최적화.md  (3) an update of 04_디자인.md (only if it exists - it is probably missing on this PC; then skip it)  (4) 00_회의요약.md
Never modify 01_추가기능.md or the files in _근거/.

Context: "화물잇다" matches shippers (화주) with cargo-truck drivers (기사). Phase 2 is finished and merged to `dev`. Phase 3 is about FINISHING QUALITY (완성도), not piling on features. The team will discuss these drafts in a meeting before anything is implemented. Team parts: A(khm) = P1 member/verification, P3-7·8, P5 recurring / B(RedMercenary) = P2 request registration, round trip / C(me) = P3 matching + frontend & design / D(JinHeon) = P6 notifications, P4 trip execution. Scope rules: docs/기획/운송시나리오.md. Any DB change = new ver19 file + team agreement.

STEP 0 - SKILLS: use verification-before-completion if available (do NOT install anything; if missing, note it and continue).

STEP 1 - READ FULLY (yourself):
- Claude outputs/3차_초안/_근거/02_보안_근거.md and 03_최적화_근거.md (whole files)
- Claude outputs/3차_초안/02_보안_설계.md and 03_최적화_B_경로.md if they exist (whole files). They were written earlier by a planner: KEEP their decisions and items (same IDs), merge them into 02_보안.md / 03_최적화.md, and add only what is missing (the endpoint-by-endpoint audit for 02; Part A service performance for 03). Do not redo their analysis.
- Claude outputs/3차_초안/01_추가기능.md sections 0, 2, 3 (C1 신고 · A1 이미지 · B1 거리 entries), 5, 6
- docs/보안/보안.md, docs/기획/fix-backlog.md section 7, docs/기획/2차_내용.md section 10 table
- Claude outputs/3차_초안/04_디자인.md sections 0, 2, 3-A, D-01, 5, 6 (if it exists)
Do NOT re-read the whole codebase. Open a code file only (a) to spot-check citations from the fact sheets - at least 10 per document - or (b) where a fact sheet says "확인 못 함" or a "확인 포인트" needs a verdict. Keep a notes file outside the repo.

Rules:
1. READ-ONLY except the four output files. No git write commands, no database, no servers, no requests to servers.
2. Every claim about code cites file:line (from the fact sheets or your own check). Unverified = "확인 못 함". No invented numbers; external facts only with link + date.
3. Security is a DEFENSIVE review of our own code: describe risks and fixes only - no exploit code, no attack payloads.
4. Plain, short Korean in documents. Reply to me in English.
5. Favor finishing existing flows over new features. Keep P0 short. P0 = 시연 · 실사용에 없으면 안 됨, P1 = 완성도가 크게 오름, P2 = 시간 남으면.

Template for 02 and 03 (exactly these sections):
0. 한 줄 요약 / 1. 지금 상태 (file:line) / 2. 제안 목록 표: ID | 항목 | 왜 (문제 · 근거) | 할 일 | DB 변경 (ver19?) | 크기 S/M/L | 우선순위 | 담당 파트 제안 | 다른 문서 연결 / 3. 항목별 상세 (P0 · P1만): 지금 → 바꾼 뒤, 화면 · API · DB 영향, 테스트 방법, 위험 / 4. 안 할 것 · 미룰 것 / 5. 회의에서 정할 질문 (선택지 2~3개 + 추천과 이유) / 6. 다른 문서로 넘길 것 / 7. 근거 · 출처 / 8. 읽은 자료 · 쓴 스킬 (which fact-sheet sections, which files you opened yourself, spot-check count and results)

=== PHASE B - 02_보안.md ===
From 02_보안_근거.md: judge every endpoint in 02-1 (안전 / 확인 필요 / 위험) and summarize the risky ones; then sessions & SUSPENDED (tie to 01 C1), client-trusted money values (tie to 01 B1), error leakage, abuse limits, secrets in application.properties (if the repo is public this is urgent - say how to check and what to rotate), file upload design for 01 A1 (incl. the /uploads/** vs /api cookie-scope issue), personal data exposure, dependencies (02-8: Spring Security 7.0.0-7.0.4 has authorization-bypass CVEs fixed in 7.0.5 - the version actually used is unconfirmed; make 'check the resolved version with `gradlew dependencyInsight --dependency spring-security-core --configuration runtimeClasspath` and upgrade if ≤7.0.4' an item, P0 if it turns out ≤7.0.4), the single-role token (userType chosen as admin > driver > shipper, so a user who is both driver and shipper may lose shipper access - judge whether this matters), and the 5 endpoints with no frontend caller. Severity 높음/중간/낮음 per item with fix direction; 높음 → P0.

=== PHASE C - 03_최적화.md ===
Part A 서비스 성능 · 코드 품질 (from 03-1..03-7): pick what actually matters for this project's size; for each item give how to measure before/after (exact command or test), expected effect, risk. No numbers without measurement. Include HikariCP settings for Supabase with concrete proposed values marked "측정 후 확정".
Part B 배차 · 경로 최적화: take it from 03_최적화_B_경로.md as written (same IDs, same recommendation) - do not redo it; only fix links to Part A items.

=== PHASE D - update 04_디자인.md (only if it exists; otherwise skip and say so) ===
Edit ONLY that file:
- Add the new screens 01 hands to design (profile photo upload/display, report form, admin report review / sanction, and any other in 01 section 6) as new D-items in section 2 and short entries in section 3, using D-01 principles and the shared parts already in the document.
- Fix D-12 (화주 요청 상세, pilot 2) priority P1 → P0 to match 3-A step 3.
- Update section 6 (remove "01 파일이 없어 못 봤다") and add one line to section 8 about this update.
Do not rewrite or re-verify the rest.

=== PHASE E - 00_회의요약.md (max ~150 lines, Korean) ===
From sections 2, 5 and 6 of 01-04:
1. 모든 문서의 P0 한 표: ID | 항목 | 문서 | 담당 | 크기 | DB 변경
2. 문서끼리 겹치거나 부딪히는 것과 정리 방법
3. 개편과 상관없이 지금 바로 고칠 버그 (e.g. fix-backlog 7: arrival time 9 hours early, settlement totals per page)
4. ver19 DB 변경 모음 (table / column / constraint, from which item)
5. 회의에서 꼭 정할 질문 8개 이내 (deduplicated, options + recommendation); the rest as "담당자가 정하고 알림"
6. 추천 진행 순서 (who does what first, first 1-2 weeks)

FINAL REPLY (English, short): paths written, whether 04 was updated or skipped, spot-check counts, top 3 items per document, anything unfinished.
```
