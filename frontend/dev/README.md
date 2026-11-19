# 임시 도로 경로 테스트

`npm run dev`의 지도 보기 (테스트) → 도로 경로 찾기에서만 사용합니다.
카카오모빌리티 자동차 추천 경로를 선으로 표시하고 총거리(m/km)를 보여 줍니다.
경유지 순서는 유지하고, 왕복은 목적지에서 상차지로 복귀하는 경로를 별도 조회합니다.
거리 결과를 기존 거리 입력·견적·등록 API·DB에 반영하지 않습니다.

## 키 설정

`frontend/.env.local`에 다음 값을 직접 설정하고 개발 서버를 재시작합니다.

```dotenv
KAKAO_REST_API_KEY=카카오_앱의_REST_API_키
```

기존 `VITE_KAKAO_MAP_APP_KEY`는 지도 표시용 JavaScript 키이므로 그대로 둡니다.
REST 키에는 **VITE_ 접두사를 붙이지 않습니다.** Vite 개발 서버만 읽고 브라우저에는 내려 주지 않습니다.
키 파일은 커밋하지 않습니다. 실제 사용에는 카카오 길찾기 API 사용 권한이 필요합니다.

테스트: `node --test dev/routePreviewPlugin.test.js` (가짜 응답 사용, 실제 API 호출 없음).
참고: https://developers.kakaomobility.com/guide/navi-api/directions.html

## 제거

1. `src/pages/company/RequestCreatePage.jsx`의 RequestMapPreview import와 headerAction 전달 줄 제거.
2. `src/components/dev/RequestMapPreview.jsx` 제거.
3. `vite.config.js`의 routePreviewPlugin import와 plugins 배열 항목 제거.
4. 이 `dev/` 폴더와 `.env.local`의 KAKAO_REST_API_KEY 항목 제거.

RoutePanel의 선택 속성 headerAction은 남겨도 동작에 영향이 없습니다.
플러그인은 개발 서버에만 적용하며, 배포 빌드에는 버튼·경로 호출 코드가 포함되지 않습니다.
