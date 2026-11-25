# 로컬 DB 스키마 기준

2026-11-19 제공된 현재 DB의 참고용 SQL과 기존 로컬 스키마를 대조해 동기화했습니다.
현재 사용 중인 ver18 SQL·DBML에도 최신 신고·제재 테이블을 통합했습니다. 선택 컬럼(distance_source·fare_breakdown 등)은 포함하지 않습니다.

- `화물_ver18.dbml`: 설계 정의. 기존 파일명을 유지합니다.
- `화물_ver18.sql`: 빈 PostgreSQL DB 초기화용. 왕복 패치·포장 10종·신고·제재 테이블을 포함합니다.
- `화물_ver18_seed.sql`: 초기화 후 넣는 가상 테스트 데이터. 신고·제재 기록은 빈 상태로 시작합니다.
- 기존 ver19 파일은 별도 준비본으로 유지합니다. `ver18_to_ver19.sql`은 신고·제재가 없는 과거 DB에만 해당하며, 최신 ver18 초기화 후에는 실행하지 않습니다.
- `왕복_테스트_마이그레이션.sql`: 과거 왕복 패치 미적용 DB용 이력. 현재 기본 SQL 뒤에 실행하면 안 됩니다.

## 반영한 차이

- `reports`: 신고자·대상자·운송·배차·신고 내용·처리 정보를 저장하는 12개 컬럼.
- `user_sanctions`: 제재 종류·기간·철회·이의 제기 정보를 저장하는 16개 컬럼.
- 기존 ver19 정의의 신고자+배차 UNIQUE, 자기 신고 금지, 신고 10자 이상, 제재 기간 CHECK 및 유효 영구 정지 부분 UNIQUE를 동일하게 유지합니다.
- 기존 ver19 파일에 있던 두 테이블의 RLS 활성화 설정(정책 없음)도 유지합니다. 일반 역할의 접근 정책은 별도 설계 대상입니다.

- `shipments.return_at`: nullable timestamp. 현재 미사용.
- 예상 하차 시각은 `shipments.delivery_at`에 저장합니다. 미입력 시 차량별 도로 주행시간 + 여유 1시간을 자동 계산하며, 직접 지정한 시간이 우선합니다. 복귀 구간은 계산에서 제외합니다.
- 등록 화면은 캐시된 경로·견적으로 경유 및 하차 시각을 미리 표시합니다. 경유지는 직전 지점 시각 + 구간 주행시간 + 여유 1시간이며, 직접 입력해도 자동 최소 시각보다 이르게 지정할 수 없습니다. 경유 시각 미입력은 서버에서 자동 해석해 저장합니다. 편도의 별도 도착 기한 입력은 예상 하차 시각으로 통합하고 왕복의 복귀 기한은 유지합니다.
- 자동 계산 원본과 입력 방식(`AUTO`/`MANUAL`)은 `shipment_delivery_estimates`에 보관합니다. 서버 시작 시 `backend/src/main/resources/shipment-delivery-estimates.sql`을 멱등 적용합니다. `app.delivery-estimates.initialize-schema=false` 환경에서는 해당 SQL을 사전 적용해야 합니다. 기존 요청은 일괄 변경하지 않습니다.
- 기존 진행 중 요청의 하차 예정 시각이 없으면 차량 일정 조회 시 저장된 좌표와 경유 일정으로 계산해 같은 테이블에 캐시합니다. 기존 `delivery_at`과 직접 지정값은 덮어쓰지 않습니다. 계산값은 차량 일정과 요청 상세에서 함께 표시하며, 위치 정보가 없거나 도로 조회가 실패하면 미정 상태로 유지합니다.
- `shipment_cargo_items.returns_to_origin`: NOT NULL boolean, 기본 false. 복귀 화물의 하차 경유지는 NULL.
- `shipment_stop_executions`: RETURN 허용, 복귀 인수자 검사, 배차별 복귀 1건 부분 UNIQUE.
- 왕복의 delivery는 납품지, pickup은 출발·복귀지. 출발·납품 좌표 일치 CHECK 제거.
- 포장 종류: PALLET / BOX / BUNDLE / SACK / TON_BAG / DRUM / ROLL / CRATE / UNPACKED / OTHER.
- 자동 증가 키: 첨부 기준 `GENERATED ALWAYS AS IDENTITY`.

DBML의 increment만 재수출하면 BY DEFAULT로 나올 수 있으므로 SQL을 생성할 때 ALWAYS로 맞춥니다.
DBML 주석의 부분 UNIQUE 인덱스 15개도 포함해야 합니다.

## 참고용 SQL의 한계

제공본은 실행용 덤프가 아닙니다. 테이블 CHECK, 인덱스, 타입 길이·정밀도, FK 옵션이 생략되어 있고
복합 FK는 같은 이름의 여러 행으로 나뉘어 있습니다. 따라서 기존 문자열 길이·숫자 정밀도,
CHECK·인덱스·복합 FK 및 삭제/지연 옵션을 유지했습니다. 실제 DB 전체 정의와 완전히 같다는 의미는 아닙니다.
그 항목까지 동일하게 맞추려면 실제 DB의 schema-only 덤프로 추가 대조해야 합니다.

## 실행과 검증

새 DB는 기본 SQL → 시드 순서로 실행합니다. Docker와 내장 PostgreSQL 테스트 모두 이 두 파일을 사용합니다.
기존 Docker 볼륨은 파일 수정만으로 변경되지 않습니다. 데이터가 있는 DB에는 초기화 SQL을 다시 실행하지 말고,
현재 적용 상태를 확인한 뒤 별도 마이그레이션을 작성해야 합니다.

`backend`에서 `./gradlew.bat test`로 실제 PostgreSQL 초기화, Hibernate validate 및 기존 기능을 확인합니다.
통합 구조는 테이블 29개, CHECK 153개, FK 87개, 부분 UNIQUE 15개입니다.
