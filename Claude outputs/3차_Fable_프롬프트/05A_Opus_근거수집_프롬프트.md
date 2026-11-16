# 05A. Opus 5.5: 02 · 03용 근거 자료 모으기 (보조, 05B보다 먼저)

## 왜 나눴나
- **Opus = 많이 읽고 사실만 모으기** (API 권한 표, 쿼리 · 인덱스 표, 설정, API 호출 위치). 판단 · 우선순위는 안 씀
- **Fable(05B) = 판단 · 계획 · 정리.** Fable이 백엔드 281개를 다시 읽지 않고 이 근거 자료로 문서를 써서 Fable 한도를 아낌

## 돌리기 전에
1. GitHub Desktop **Fetch → Pull** (`origin/ggm-ver04-Algorithm` 브랜치가 받아짐)
2. Claude Code `/model` → **Opus 5.5**
3. **새 세션**에 아래 블록 통째로. 브랜치 바꾸지 말 것
4. 끊기면 `/resume` → 그 대화 → `Continue from your notes file. Do not re-read files already in the notes.`
5. 끝나면 `Claude outputs/3차_초안/_근거/` 에 파일 2개가 생김 → **05B(Fable)로**

```
Your job is FACT GATHERING ONLY for two planning documents that another model will write later. Write exactly two files and nothing else:
  Claude outputs/3차_초안/_근거/02_보안_근거.md
  Claude outputs/3차_초안/_근거/03_최적화_근거.md
Do NOT write recommendations, priorities, severities, plans or opinions. Write facts with file:line. Where you suspect something worth checking, add a neutral "확인 포인트:" line (one line, no verdict).

Context: "화물잇다" matches shippers (화주) with cargo-truck drivers (기사). Repo root = current folder, branch `dev`. frontend/ = React 19 + Vite + Tailwind v4 + react-router 7 + Redux + axios. backend/ = Spring Boot 4.1.2, Java 21, JPA, ddl-auto=validate, PostgreSQL (shared DB on Supabase; tests use embedded PostgreSQL). DB: db/화물_ver18.dbml, db/화물_ver18.sql, db/왕복_테스트_마이그레이션.sql. Claude outputs/3차_초안/01_추가기능.md already exists (read sections 1 and 6 only, to know what is already verified; do not modify it).

Rules:
1. READ-ONLY except the two files above. No git write commands (no fetch/pull/checkout). Do not connect to any database, do not start servers, do not send requests to any server.
2. Read each file at most once. Keep a notes file OUTSIDE the repo (session temp/scratchpad); after compaction or resume, continue from it.
3. No subagents. At most 6 web searches (only for item 02-9 dependency vulnerabilities), each with link + date.
4. MASK secrets: never copy a password, key or JWT secret value into any file - write "(값 있음, 가림)".
5. This is a defensive review of our own code: no exploit code, no attack payloads.
6. Write in short Korean; file paths, code names and tables as-is. Finish and save 02_보안_근거.md before starting 03_최적화_근거.md.

STEP 1 - READ (MUST READ FULLY, yourself, first line to last):
- backend/src/main/java/ - EVERY file
- backend/src/main/resources/application.properties, backend/build.gradle
- db/화물_ver18.dbml, db/화물_ver18.sql, db/왕복_테스트_마이그레이션.sql, db/최적화_경로_알고리즘/ (both docs)
- docs/보안/보안.md, docs/보안/로그인_쿠키.md
- frontend/package.json, frontend/vite.config.*, frontend/index.html, frontend/src/App.jsx, frontend/src/api/ (every file), frontend/src/utils/cargoPlan.js, frontend/src/components/layout/ (every file)
- frontend/src/pages and components: grep for API calls and data loading (api imports, useEffect, setInterval, Promise.all, request loops) and read those spots only.
- Branch origin/ggm-ver04-Algorithm: `git branch -a`; if present, `git diff --stat origin/dev...origin/ggm-ver04-Algorithm` and `git show origin/ggm-ver04-Algorithm:<path>` for each added file. If absent: "확인 못 함 (브랜치 없음)".

=== FILE 1: _근거/02_보안_근거.md ===
02-1. 모든 API 표: method | path | controller:line | 로그인 필요? | 역할 확인 (where, file:line) | 소유자 확인 (how: which service method / query, file:line) | 경로·본문의 ID | 확인 포인트. EVERY endpoint, none skipped; give the total count.
02-2. 인증 · 세션: JWT filter order, cookie attributes (name, HttpOnly, SameSite, Path, Max-Age, Secure), XSRF, token_version use, where users.status / verification_status SUSPENDED is checked (and where it is NOT, e.g. login, existing tokens).
02-3. 클라이언트 값을 그대로 믿는 곳: distanceKm, fare, weights/quantities, status values, anything taken from the request body that affects money or state (file:line).
02-4. 입력 검증 · 오류 응답: global exception handler(s), what message/body is returned for 400/403/404/500, whether stack traces or exception messages can reach the client.
02-5. 남용 방지: any rate limit / attempt counter for login, password reset, SMS code, sign-up (present or not, file:line).
02-6. 설정 · 비밀값: every property in application.properties with its default (secrets masked), CORS origins, forward-headers, show-sql, multipart limits, upload path, WebConfig resource handlers.
02-7. 업로드 관련 코드: every place that handles files, upload paths or image URLs (or "없음").
02-8. 개인정보가 나가는 응답: DTOs that include phone, name, email, license or business numbers - who receives them and in which status (e.g. driver phone before acceptance).
02-9. 의존성: table of key libraries and versions from build.gradle and package.json; known vulnerabilities only from web search with link + date, else "확인 필요".
02-10. 읽은 파일: table 폴더 | 전체 | 끝까지 읽음 | 열어 봄 | 안 봄.

=== FILE 2: _근거/03_최적화_근거.md ===
03-1. 모든 repository 쿼리 표: repository.method | JPQL / native / derived | WHERE · ORDER BY columns | join fetch / EntityGraph | paging | matching index in db/화물_ver18.sql (index name or "없음").
03-2. 목록 API 흐름: list endpoint → service → DTO mapping; mark lazy associations touched inside loops (N+1 후보) with file:line.
03-3. 트랜잭션: @Transactional at class/method level, readOnly or not, long work inside transactions (file:line).
03-4. DB 연결 · JPA 설정: HikariCP and JPA properties as set (and which defaults apply), Supabase URL port (5432 session / 6543 transaction).
03-5. 스케줄러: each @Scheduled - cron, what it queries, locking (file:line).
03-6. 프런트 API 호출: page/component | API calls | loops, waterfalls, Promise.all, polling interval | file:line (e.g. MyAssignmentsPage, useVehicleRuns).
03-7. 번들 · 자산: dependencies from package.json, lazy-loaded routes in App.jsx, large static assets (scroll video frames, fonts), anything loaded from external URLs.
03-8. 배차 · 경로 최적화 초안: neutral summary of db/최적화_경로_알고리즘/ docs and the ggm-ver04-Algorithm code (what it computes, inputs/outputs, tests), and the current rule-based logic (cargoPlan.js, ShipmentServiceImpl distributeCargo) with file:line.
03-9. 읽은 파일: same table.

FINAL REPLY (English, short): the two paths, the endpoint count in 02-1, the query count in 03-1, and anything 확인 못 함.
```
