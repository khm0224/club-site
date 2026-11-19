# 기사 프로필 사진 API (3차 A1)

화면을 만드는 사람이 보는 정리입니다. 기사 본인이 사진을 올리고, 화주는 지원자 목록 · 요청 상세에서 그 사진을 봅니다.
규칙의 이유는 [보안.md 9. 올린 파일 (SD1)](../보안/보안.md#9-올린-파일-3차-sd1) 에 있습니다.

## 한눈에

| 하는 일 | 요청 | 누가 | 성공 |
|---|---|---|---|
| 올리기 (교체 포함) | `POST /api/drivers/me/profile-image` (multipart, 칸 이름 `file`) | 기사 본인 | 200 `{ "profileImageUrl": "/api/files/profile/<무작위값>" }` |
| 지우기 | `DELETE /api/drivers/me/profile-image` | 기사 본인 | 200 (사진이 없어도 200) |
| 보기 | `GET /api/files/profile/<무작위값>` | 로그인한 누구나 | 200, `image/jpeg` 바이트 |

- 사진 주소는 모두 `/api` 아래입니다. 로그인 쿠키가 `/api` 에만 실려서, `/uploads/...` 같은 길은 없앴습니다.
- 값을 바꾸는 요청(올리기 · 지우기)은 다른 요청과 똑같이 `X-XSRF-TOKEN` 헤더가 필요합니다.
- 화주(회사 회원)가 올리거나 지우면 **403**, 로그인 없이 **401**.

## 사진 주소가 실리는 곳

| 응답 | 칸 | 값 |
|---|---|---|
| `GET /api/users/me` (기사) | `driver.profileImageUrl` | 내 사진 주소 · 없으면 `null` |
| `GET /api/requests/{id}/applications` (화주, 지원자 목록) | 각 지원자 `driver.profileImageUrl` | 그 기사의 사진 주소 · 없으면 `null` |
| `GET /api/requests/{id}` (요청 상세) | `assignment.driverProfileImageUrl` | 선정된 기사의 사진 주소 · 없으면 `null` |

`null` 이면 이름 **첫 글자 동그라미**를 보여 주세요 (사진이 없는 기사가 기본 상태).

`<img src={url}>` 로 그냥 쓰면 됩니다 (같은 사이트라 로그인 쿠키가 같이 갑니다).

## 올리기

```
POST /api/drivers/me/profile-image
Content-Type: multipart/form-data
file=<사진 파일>
```

```js
const form = new FormData();
form.append('file', fileInput.files[0]);
await api.post('/drivers/me/profile-image', form); // Content-Type 은 직접 적지 않기 (브라우저가 경계값을 넣음)
```

서버가 하는 일:
1. 5MB 이하 · 실제 내용이 JPG 또는 PNG 인지 확인 (파일 이름 · 확장자 · 보낸 형식은 보지 않음)
2. **긴 변 512px 로 줄인 JPEG 한 장으로 새로 그려** 저장 (원본은 버림 → 촬영 위치 같은 정보가 지워짐, 투명한 PNG 는 흰 바탕)
3. 이름은 서버가 만든 무작위 값. 새로 올리면 **주소가 바뀌고** 옛 사진은 지워짐

화면에서 미리 걸러 주면 좋은 것: 5MB 넘는 파일, JPG · PNG 가 아닌 파일. (서버도 막지만 바로 알려 주는 편이 낫습니다.)

## 오류

모두 `{ "success": false, "message": "…" }` 이고 화면에 `message` 를 그대로 보여 주면 됩니다.

| 상태 | 언제 | message |
|---|---|---|
| 400 | `file` 칸이 없거나 빈 파일 | 사진 파일을 선택해 주세요. |
| 400 | 5MB 초과 (서버 앞단에서 거절해도 같은 문구) | 사진은 5MB 이하만 올릴 수 있습니다. |
| 400 | JPG · PNG 가 아님 (GIF · 글자 파일 · 이름만 .jpg 인 파일 등) | JPG 또는 PNG 사진만 올릴 수 있습니다. |
| 400 | 파일은 작아도 가로 × 세로가 2,500만 화소(약 5000 × 5000) 초과 | 사진이 너무 큽니다. … |
| 400 | 깨졌거나 중간에 잘린 사진 | 사진을 읽을 수 없습니다. 다른 파일로 올려 주세요. |
| 401 | 로그인 안 됨 | |
| 403 | 기사가 아님 | |

보기(`GET`)는 주소 값이 UUID 모양이 아니거나, 그 값을 가진 기사가 없거나, 파일이 없으면 모두 같은 **404**.

## 알아 둘 것

- **사진 주소는 사진이 바뀌면 달라집니다.** 화면에서 주소를 오래 저장해 두지 말고 응답에서 받은 값을 쓰세요. 옛 주소는 404.
- 응답 헤더: `Content-Type: image/jpeg`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, max-age=3600`.
- 기사가 탈퇴하면 사진 파일과 칸이 함께 지워집니다.
- 알려진 한계: 스마트폰 사진의 **회전 정보(EXIF)를 읽지 않아** 옆으로 누운 사진은 누운 채로 저장됩니다.

## 서버 설정

- 파일은 서버 폴더에 둡니다. 폴더는 환경변수 `images_path` (기본: `application.properties` 의 `com.clubsite.upload.path`). 폴더 안은 `profile/<무작위값>.jpg`.
- 폴더는 웹으로 직접 열리지 않습니다 (옛 `/uploads/**` 연결 삭제). 오직 위의 `GET` 으로만 나갑니다.
- 저장 방식은 `FileStorage` 인터페이스 뒤에 있어서, 나중에 클라우드 저장소(Supabase Storage 등)로 바꿔도 이 API 는 그대로입니다.

## 자동 테스트

`ProfileImageProcessorTest`(검사 · 줄이기 12) · `LocalFileStorageTest`(저장 · 경로 조작 5) · `ProfileImageApiTest`(API 12).
