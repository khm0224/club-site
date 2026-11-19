# 신고 · 제재 API (3차 C1)

화주 · 기사가 운송 1건에 대해 상대를 신고하고, 관리자가 경고 · 일시 정지 · 영구 정지로 처리하는 기능입니다.
화면(D-17 신고 · D-18 관리자 · D-19 정지 안내)을 만드는 사람이 이 표대로 호출하면 됩니다. 규칙의 근거는 `Claude outputs/3차_계획서/01_추가기능.md` C1 · `02_보안.md` SD3 · SD4.

로그인 방식은 다른 API와 같습니다 (쿠키 + `X-XSRF-TOKEN`, [로그인_쿠키.md](../보안/로그인_쿠키.md)). 응답은 `{ success, data, message }`.

## 목차

- [한눈에 보기](#한눈에-보기)
- [신고하기 (화주 · 기사)](#신고하기-화주--기사)
- [내 제재 · 이의 제기 (화주 · 기사)](#내-제재--이의-제기-화주--기사)
- [관리자: 신고 처리](#관리자-신고-처리)
- [관리자: 제재 관리 · 이의 제기 답](#관리자-제재-관리--이의-제기-답)
- [정지되면 어디가 막히나](#정지되면-어디가-막히나)
- [알림](#알림)
- [값 목록](#값-목록)
- [정해 둔 숫자 (제안값)](#정해-둔-숫자-제안값)

---

## 한눈에 보기

| 누가 | 요청 | 하는 일 |
|---|---|---|
| 화주 · 기사 | `POST /api/reports` | 신고하기 |
| 화주 · 기사 | `GET /api/reports/me` | 내가 낸 신고 (최근 50건) |
| 화주 · 기사 | `GET /api/sanctions/me` | 내가 받은 제재 (정지 안내 · 내 제재 내역) |
| 화주 · 기사 | `POST /api/sanctions/{id}/appeal` | 이의 제기 (제재 1건에 한 번) |
| 관리자 | `GET /api/admin/reports` | 신고 목록 (오래된 것부터, 상태별) |
| 관리자 | `GET /api/admin/reports/{id}` | 신고 상세 (글 · 양쪽 기록 · 운송 기록) |
| 관리자 | `POST /api/admin/reports/{id}/review` | 검토 시작 (접수 → 검토 중) |
| 관리자 | `POST /api/admin/reports/{id}/dismiss` | 기각 (사유 필수) |
| 관리자 | `POST /api/admin/reports/{id}/sanction` | 경고 · 일시 정지 · 영구 정지 |
| 관리자 | `POST /api/admin/sanctions` | **신고 없이** 회원에게 바로 제재 (이메일로 찾음) |
| 관리자 | `GET /api/admin/sanctions` | 제재 목록 (`?activeOnly` · `?appealPending`) |
| 관리자 | `POST /api/admin/sanctions/{id}/revoke` | 제재 취소 (사유 필수) |
| 관리자 | `POST /api/admin/sanctions/{id}/appeal-reply` | 이의 제기에 답 (유지 · 취소) |

관리자가 아닌 사람이 `/api/admin/**`을 부르면 `403`, 관리자가 `/api/reports/**` · `/api/sanctions/**`을 부르면 `403`.
**신고를 바꾸는 관리자 작업**(검토 · 기각 · 제재 · 취소 · 답)은 토큰이 아니라 DB에서 지금 관리자인지 한 번 더 확인합니다. 관리자 표시를 내린 뒤에는 옛 토큰으로도 `403 관리자만 할 수 있습니다.`

---

## 신고하기 (화주 · 기사)

`POST /api/reports`

```json
{ "shipmentAssignmentId": 12, "reasonCode": "NO_SHOW", "description": "약속한 시간에 오지 않았고 전화도 받지 않았어요" }
```

- **신고당할 사람은 보내지 않습니다.** 서버가 그 배차의 상대방으로 정합니다 (화주가 신고하면 기사, 기사가 신고하면 화주). 다른 칸을 보내도 무시합니다.
- 신고할 수 있는 사람 = 그 운송의 **요청을 보낸 화주** 또는 **배차된 기사**.
- 응답 `201`: `reportId · shipmentId · shipmentAssignmentId · reasonCode · reasonLabel · description · status · statusLabel · reportedName · createdAt · handledAt`. 관리자 메모는 내려가지 않습니다.

| 상태 | 언제 | 메시지 |
|---|---|---|
| `400` | 글이 앞뒤 공백을 뺀 10자 미만 · 1,000자 초과 | 신고 내용은 10자 이상 1,000자 이하로 적어 주세요. |
| `400` | 사유 · 운송 · 글이 빠짐, 없는 사유 값 | 신고 사유를 골라 주세요. 등 |
| `403` | 관리자 · 화주 / 기사가 아님 | 권한이 없습니다. |
| `404` | 그 운송의 당사자가 아님 (없는 번호와 같은 응답) | 신고할 운송을 찾을 수 없습니다. |
| `409` | 기사가 수락하기 전 · 거절된 배차 | 기사가 배차를 수락한 뒤부터 신고할 수 있습니다. |
| `409` | 운송이 끝난 뒤 7일 지남 | 신고 기간이 지났습니다. 운송이 끝난 뒤 7일까지 신고할 수 있습니다. |
| `409` | 같은 운송을 같은 사람이 두 번째 | 이 운송은 이미 신고했습니다. |
| `429` | 오늘 낸 신고가 한도(5건)를 넘음 | 하루에 낼 수 있는 신고는 5건입니다. 내일 다시 신고해 주세요. |

- 수락한 뒤 **기사가 취소한 배차**도 신고할 수 있습니다 (끝난 시각 + 7일까지).
- 화면 힌트: 사유 목록은 아래 [값 목록](#값-목록)의 `label`을 그대로 쓰면 됩니다. 신고한 사람은 접수 알림을 받습니다.

`GET /api/reports/me` → 내가 낸 신고 배열 (위와 같은 모양). **내가 낸 것만** 보이고, 내가 신고당한 건은 이 목록에 없습니다.

---

## 내 제재 · 이의 제기 (화주 · 기사)

`GET /api/sanctions/me`

```json
[{ "sanctionId": 3, "sanctionType": "SUSPENSION", "typeLabel": "일시 정지",
   "reason": "약속을 어기고 연락이 안 돼 일시 정지합니다",
   "startsAt": "2026-11-19T15:00:00", "endsAt": "2026-11-26T15:00:00",
   "active": true, "revoked": false, "createdAt": "2026-11-19T15:00:00",
   "canAppeal": true, "appealText": null, "appealedAt": null, "appealReply": null, "appealRepliedAt": null }]
```

- `active` = 지금 효력이 있는가. **맨 위 "정지 중" 안내 띠**는 `active`가 `true`인 일시 정지 중 `endsAt`이 가장 늦은 것을 보여 주면 됩니다. 경고는 늘 `false`.
- `reason`은 당사자에게 보여 주는 글입니다. 신고한 사람 · 신고 글 · 처리한 관리자는 내려가지 않습니다.
- `canAppeal` = 이의 제기를 낼 수 있는가 (아직 안 냈고, 취소되지 않았고, 영구 정지가 아님).
- 이의 제기를 한 뒤에는 `appealText` · `appealedAt`이, 관리자가 답한 뒤에는 `appealReply` · `appealRepliedAt`이 채워집니다.

`POST /api/sanctions/{sanctionId}/appeal`

```json
{ "text": "그날은 차량 고장으로 연락이 늦었어요 증빙도 드릴 수 있어요" }
```

| 상태 | 언제 | 메시지 |
|---|---|---|
| `200` | 접수됨 | (응답 = 갱신된 제재 1건, `canAppeal: false`) |
| `400` | 글이 10자 미만 · 1,000자 초과 | 이의 제기 내용은 10자 이상 1,000자 이하로 적어 주세요. |
| `404` | 남의 제재 · 없는 번호 | 제재를 찾을 수 없습니다. |
| `409` | 이미 냄 | 이미 이의를 제기했습니다. 제재 1건에 한 번만 낼 수 있습니다. |
| `409` | 이미 취소된 제재 | 이미 취소된 제재입니다. |

- **정지 중에도 낼 수 있습니다** (새 일만 막히므로).
- 영구 정지는 로그인이 안 되어 이의 제기를 쓸 수 없습니다.

---

## 관리자: 신고 처리

### 목록 · 상세

`GET /api/admin/reports?status=RECEIVED,IN_REVIEW&page=1&size=20`

- `status`를 비우면 전체, 쉼표로 여러 개. 모르는 값이면 `400`. 오래된 것부터. `size`는 최대 100.
- 응답 `data`: `{ content: [...], page, size, totalElements, totalPages, hasNext }`.
- 한 줄: `reportId · status · statusLabel · reasonCode · reasonLabel · reporterName · reportedName · shipmentId · shipmentTitle · createdAt · handledAt`.
- 탭 구성 제안: 접수(`RECEIVED`) / 검토 중(`IN_REVIEW`) / 처리함(`ACTION_TAKEN`) / 기각(`DISMISSED`).

`GET /api/admin/reports/{reportId}` → 상세. 없는 번호는 `404`.

| 칸 | 내용 |
|---|---|
| `description` · `adminMemo` · `handledByName` · `handledAt` | 신고 글 · 관리자 메모(관리자만 봄) · 처리한 관리자 · 처리 시각 |
| `reporter` · `reported` | `userId · name · userType · reportsFiled · reportsDismissed · reportsReceived · sanctionsReceived · ratingAverage · ratingCount` |
| `shipment` | 운송 제목 · 상태 · 출발 · 도착 주소 |
| `assignment` | 배차 상태 · 수락 · 출발 · 상차 · 하차 · 종료 시각 · 취소 사유 |
| `visits` | 지점별 운행 기록 (최초 상차지 → 경유지 → 최종 하차지 → 복귀지): 도착 · 완료 시각, 인수자 이름, 메모 |

`reportsDismissed`는 **이 사람이 낸 신고 중 기각된 수**입니다. 거짓 신고가 반복되는지 보는 값이고, 자동으로 제재하지는 않습니다.

### 처리

모두 응답은 갱신된 **상세**입니다. 이미 처리한 신고에 다시 하면 `409`.

| 요청 | 본문 | 설명 |
|---|---|---|
| `POST /{id}/review` | 없음 | 접수 → 검토 중. 접수 상태에서만 (`409`: 이미 검토를 시작했거나 처리한 신고입니다.) |
| `POST /{id}/dismiss` | `{ "memo": "증거가 부족해 기각합니다" }` | 기각. **사유 필수**, 처리자 · 시각이 남음 |
| `POST /{id}/sanction` | `{ "sanctionType", "reason", "memo?", "days?" }` | 제재. 아래 표 |

`sanction` 본문:

| `sanctionType` | `days` | 효과 |
|---|---|---|
| `WARNING` 경고 | 보내지 않음 | 기록 + 알림만. 이용에 영향 없음 |
| `SUSPENSION` 일시 정지 | **1~90일 필수** | 기간 동안 **새 일**(요청 등록 · 지원 · 수락 등)만 막음. 하던 운송 · 정산은 그대로 |
| `BAN` 영구 정지 | 보내지 않음 | 로그인 불가 + 이미 받은 토큰도 무효. **진행 중인 운송이 없을 때만** |

- `reason` = **당사자에게 보여 주는 사유** (필수, 500자까지). `memo` = 관리자만 보는 메모 (선택).
- 관리자(자기 자신 · 다른 관리자)는 제재할 수 없습니다 (`400`).
- 영구 정지가 `409`인 경우: 진행 중인 운송 · 요청이 있음 (화주 = 요청이 REQUESTED · ASSIGNED · PICKED_UP · DELIVERED, 기사 = 배차가 PENDING ~ DELIVERED), 또는 이미 정지 · 탈퇴한 계정. 먼저 일시 정지로 새 일을 막고 끝난 뒤 다시 시도합니다.
- 영구 정지를 하면 같이 정리됩니다: 검토 중 지원서 철회, 내 정기 규칙 종료, 받은 대기 제안 닫기, 우선 기사 지정 해제. 개인정보는 지우지 않습니다 (탈퇴와 다름).

---

## 관리자: 제재 관리 · 이의 제기 답

`POST /api/admin/sanctions` — **신고 없이** 회원에게 바로 제재

```json
{ "email": "driver@example.com", "sanctionType": "SUSPENSION", "reason": "운영 규칙을 어겨 일시 정지합니다", "days": 7 }
```

- 회원은 **이메일**로 찾습니다 (대소문자 구분 없음, 회원 검색 화면이 없어서). 응답은 제재 1건 (`reportId`는 `null`).
- 종류 · 기간 · 사유 규칙과 알림은 신고 제재와 같습니다 (일시 정지 `days` 1~90 필수, 경고 · 영구 정지는 기간 없음, 사유 500자). 관리자 메모는 없습니다 (담을 신고가 없어서).
- `404` 없는 이메일 · `400` 관리자(자기 자신 포함) · `409` 이미 정지 · 탈퇴한 계정, 영구 정지인데 진행 중인 운송이 있음 · `403` 관리자 아님 (DB 에서 한 번 더 확인).
- 화면: 제재 목록 위의 **"회원에게 바로 제재"** 버튼.

`GET /api/admin/sanctions?activeOnly=true&page=1&size=20`

- 기본은 전체 최근 것부터. `activeOnly=true`는 지금 효력이 있는 일시 정지 · 영구 정지만. **`appealPending=true`는 이의 제기가 있고 아직 답하지 않은 것만** (오래된 것부터).
- 한 줄: `sanctionId · userId · userName · sanctionType · typeLabel · reason · startsAt · endsAt · active · reportId · createdByName · createdAt · revokedAt · revokeReason · appealText · appealedAt · appealReply · appealRepliedAt`.

`POST /api/admin/sanctions/{id}/revoke` `{ "reason": "잘못 준 제재라 취소합니다" }`

- 취소 사유 필수. 줄은 지우지 않고 취소한 관리자 · 시각 · 사유가 남습니다. 이미 취소했으면 `409`.
- **영구 정지를 취소하면 계정이 다시 로그인할 수 있게 됩니다.** 정지 때 무효로 만든 옛 토큰은 되살아나지 않으니, 당사자는 다시 로그인해야 합니다.

`POST /api/admin/sanctions/{id}/appeal-reply` `{ "decision": "UPHOLD", "reply": "검토했지만 사실이 확인되어 유지합니다" }`

- `decision`: `UPHOLD` 유지 / `REVOKE` 취소. `reply`는 당사자에게 보여 주는 글 (필수, 1,000자까지).
- `REVOKE`면 제재도 함께 취소되고 이 답글이 취소 사유로 남습니다 (`이의 제기 수용: …`).
- 이의 제기가 없으면 `409 이의 제기가 없는 제재입니다.`, 이미 답했으면 `409 이미 답한 이의 제기입니다.` (답은 한 번).

---

## 정지되면 어디가 막히나

일시 정지는 **새 일**만 막습니다. 막힌 곳은 `403`이고, 문구에 끝나는 시각이 들어갑니다.

| 정지된 사람 | 막히는 것 | 그대로 되는 것 |
|---|---|---|
| 기사 | 공고 지원 · 배차 수락 · 정기 제안 수락 · (화주의) 지원자 선정 | 하던 운송(출발 · 상차 · 하차) · 정산 조회 · 배차 거절 · 이의 제기 |
| 화주 | 새 운송 요청 등록 · 새 정기 배송 만들기 · 지원자 선정 · 직접 배차 · 정기 자동 생성(그 날짜만 건너뜀) | 완료 확인 · 이미 올린 요청 취소 · 내 요청 보기 · 이의 제기 |

- **본인에게 보이는 문구**: `일시 정지 중이라 새 운송 요청을 등록할 수 없습니다. (사유: …, 11월 26일 15:00까지)` — 사유 포함.
- **다른 사람도 볼 수 있는 문구**(기사 공고 상세의 `blockedReason`, 화주가 정지된 기사를 선정할 때 `400`): `일시 정지 중이라 새 요청을 수락할 수 없습니다. (11월 26일 15:00까지)` — **사유 없음**.
- 기간이 끝나면 저절로 풀립니다 (끝나는 시각 직전까지 막힘). 취소한 정지 · 경고는 막지 않습니다.
- **정지된 화주가 이미 올려 둔 공고는 숨습니다** (회의 질문 4 권장안): 기사 공개 목록에서 빠지고, 공개 상세와 지원은 없는 요청과 같은 `404`. 정지가 끝나거나 취소되면 저절로 다시 보입니다. 화주 본인의 요청 보기 · 취소와, 이미 배차받은 기사의 운송은 그대로입니다. 경고는 숨기지 않습니다.
- 영구 정지된 사람은 로그인이 `403 이용할 수 없는 계정입니다.`, 이미 로그인한 화면은 다음 요청부터 `401`. 로그인 화면에서 이 문구로 이어지게 하면 됩니다.

---

## 알림

모두 종류 `NOTICE`. 알림 목록 API는 기존 `/api/notifications`.

| 받는 사람 | 제목 | 언제 | 들어 있는 것 |
|---|---|---|---|
| 신고한 사람 | 신고가 접수됐어요 | 신고 접수 | 운송 제목 (알림을 누르면 그 운송으로) |
| 신고한 사람 | 신고 검토가 끝났어요 | 기각 · 제재 처리 | "조치하지 않았어요" 또는 "필요한 조치를 했어요". **상대가 받은 제재 내용은 없음** |
| 경고 · 정지 받은 사람 | 경고를 받았어요 · 일시 정지됐어요 · 영구 정지됐어요 | 제재 | 종류 · 사유 (· 기간). **신고한 사람 · 신고 글은 없음** |
| 제재 받은 사람 | 제재가 취소됐어요 | 관리자가 취소 | 취소됐다는 것만 (사유는 안 알림) |
| 제재 받은 사람 | 이의 제기 결과가 도착했어요 | 관리자가 답함 | 결과(유지 · 취소) + 답글 (취소로 답해도 위 "취소됐어요"는 따로 가지 않음) |

신고당한 사람은 **처리되기 전에는 아무것도 모릅니다** (접수 사실도 알리지 않음).

---

## 값 목록

| `reasonCode` | 화면 문구 | 주로 |
|---|---|---|
| `NO_SHOW` | 약속한 곳에 오지 않음 · 연락 안 됨 | 둘 다 |
| `LATE` | 많이 늦음 | 화주 |
| `CARGO_DAMAGE` | 화물이 부서짐 · 없어짐 | 화주 |
| `WRONG_INFO` | 요청 내용과 실제가 다름 (화물 · 무게 · 작업) | 기사 |
| `PAYMENT` | 운임 · 정산 문제 | 기사 |
| `ABUSE` | 욕설 · 부적절한 행동 | 둘 다 |
| `OTHER` | 기타 | 둘 다 |

"주로"는 화면에서 순서를 정할 때 참고만 하세요. 서버는 어느 쪽이 보내도 받습니다.

| `status` (신고) | 라벨 | | `sanctionType` | 라벨 |
|---|---|---|---|---|
| `RECEIVED` | 접수 | | `WARNING` | 경고 |
| `IN_REVIEW` | 검토 중 | | `SUSPENSION` | 일시 정지 |
| `ACTION_TAKEN` | 처리함 | | `BAN` | 영구 정지 |
| `DISMISSED` | 기각 | | | |

---

## 정해 둔 숫자 (제안값)

계획서의 제안값이고 회의에서 바뀔 수 있습니다. 바꿀 곳도 적었습니다.

| 숫자 | 값 | 바꾸는 곳 |
|---|---|---|
| 하루 신고 한도 | 5건 (서울 시각 0시부터) | `application.properties` `app.report.daily-limit` |
| 신고할 수 있는 기간 | 운송이 끝난 뒤 7일 | `ReportServiceImpl.WINDOW_DAYS` |
| 신고 · 이의 제기 글 길이 | 10 ~ 1,000자 | `ReportServiceImpl` · `SanctionAppealService` |
| 일시 정지 기간 | 1 ~ 90일 | `AdminReportServiceImpl.MIN/MAX_SUSPENSION_DAYS` |

## 아직 안 한 것

- **신고 사진**: 3차 A1의 파일 저장 부품이 생긴 뒤 `report_attachments`로.
- **영구 정지를 먼저 거치게 하는 순서**: "일시 정지 + 이의 제기 기회를 거친 뒤에만 영구 정지"는 계획서의 제안(회의 질문 7)이라 서버가 강제하지 않습니다. 관리자가 단계를 고릅니다.
- 화면: **D-17 신고하기**(`ReportButton` · `ReportDialog` · `/company/reports` · `/driver/reports`)와 **D-18 관리자**(`/admin/reports` 목록 · `/admin/reports/:id` 상세에서 검토 · 기각 · 제재, `/admin/sanctions` 제재 취소 · 이의 제기 답)는 만들어짐. **D-19 정지 안내**(화주 · 기사 화면 위 "일시 정지 중" 띠, `/company/reports` · `/driver/reports` 의 "받은 제재" · 이의 제기 양식)도 만들어짐. 화면은 모두 갖춰짐.
