# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## 운송 요청의 도로 거리

운송 요청 화면은 백엔드 POST /api/requests/road-distance로 카카오 자동차 추천 경로(RECOMMEND)의 구간별 거리를 조회합니다.
경유 순서는 입력 순서를 유지하고, 왕복 복귀 구간은 역방향으로 별도 조회합니다.
합계는 km 소수점 한 자리로 반올림하여 기존 예상 운임과 등록 거리 값에 사용합니다.
기존 운임 공식과 DB 스키마는 유지합니다. 조회 실패 시 수동 거리나 직선거리로 대체하지 않고 등록을 중단합니다.
기존 운송 요청에 저장된 거리는 소급 수정하지 않습니다.

백엔드 실행 환경의 KAKAO_REST_API_KEY 또는 로컬 backend/.env에 같은 이름으로 REST 키를 설정하고 백엔드를 재시작하세요.
backend/.env는 Git에서 제외됩니다. 키에는 VITE_ 접두사를 붙이지 않습니다.
백엔드 실행 명령과 IDE 작업 디렉터리는 [백엔드 실행 안내](../backend/README.md)를 따릅니다. 루트 `.env`는 자동 로딩하지 않습니다.
개발용 지도 미리보기는 기존 frontend/.env.local 키를 계속 사용합니다.

등록 시에는 클라이언트 거리·좌표를 신뢰하지 않고 서버가 카카오 주소 검색으로 좌표를 확인한 뒤 도로 거리와 운임을 다시 산출하여 저장합니다. 주소가 불명확하거나 API 조회가 실패하면 등록하지 않습니다. 거리 직접 입력 견적 API는 참고용이며 등록값으로 사용되지 않습니다.

경유·왕복도 여러 대 모집할 수 있습니다. 포장 수량을 차량별로 배분하고 구간별 최대 동시 적재량을 검증합니다.
배정된 작업이 없는 경유지는 해당 차량에서 제외하고, 각 차량의 도로 거리·경유 횟수로 운임을 계산합니다.
등록 화면에는 차량별 방문 경로·거리·운임과 전체 합계를 표시하며, 같은 group_id로 차량별 요청을 저장합니다.
입력한 출발지와 최종 목적지, 왕복 복귀는 유지합니다. 방문 순서 최적화나 차량별 수동 경로 지정은 포함하지 않습니다.
