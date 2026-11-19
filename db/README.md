# 로컬 DB 스키마 기준

2026-11-19 제공된 현재 DB의 참고용 SQL과 기존 로컬 스키마를 대조해 동기화했습니다.
이번 작업은 현재 구조 정리이며, 3차 계획의 신고·제재 테이블 및 선택 컬럼은 포함하지 않습니다.

- `화물_ver18.dbml`: 설계 정의. 기존 파일명을 유지합니다.
- `화물_ver18.sql`: 빈 PostgreSQL DB 초기화용. 왕복 패치와 포장 10종을 포함합니다.
- `화물_ver18_seed.sql`: 초기화 후 넣는 가상 테스트 데이터.
- `왕복_테스트_마이그레이션.sql`: 과거 왕복 패치 미적용 DB용 이력. 현재 기본 SQL 뒤에 실행하면 안 됩니다.

## 반영한 차이

- `shipments.return_at`: nullable timestamp. 현재 미사용.
- `shipment_cargo_items.returns_to_origin`: NOT NULL boolean, 기본 false. 복귀 화물의 하차 경유지는 NULL.
- `shipment_stop_executions`: RETURN 허용, 복귀 인수자 검사, 배차별 복귀 1건 부분 UNIQUE.
- 왕복의 delivery는 납품지, pickup은 출발·복귀지. 출발·납품 좌표 일치 CHECK 제거.
- 포장 종류: PALLET / BOX / BUNDLE / SACK / TON_BAG / DRUM / ROLL / CRATE / UNPACKED / OTHER.
- 자동 증가 키: 첨부 기준 `GENERATED ALWAYS AS IDENTITY`.

DBML의 increment만 재수출하면 BY DEFAULT로 나올 수 있으므로 SQL을 생성할 때 ALWAYS로 맞춥니다.
DBML 주석의 부분 UNIQUE 인덱스 14개도 포함해야 합니다.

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
통합 구조는 테이블 27개, CHECK 142개, FK 79개, 부분 UNIQUE 14개입니다.
