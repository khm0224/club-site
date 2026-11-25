-- 차량 차종에 냉장·냉동 조절 가능 탑차/윙바디만 추가한다.
-- 사용자 DB에 이미 적용한 경우 다시 실행할 필요가 없다. 기존 차량은 자동 변환하지 않는다.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.vehicles
    DROP CONSTRAINT IF EXISTS vehicles_vehicle_type_check,
    DROP CONSTRAINT IF EXISTS chk_vehicles_vehicle_type;
ALTER TABLE public.vehicles ADD CONSTRAINT chk_vehicles_vehicle_type
    CHECK (vehicle_type IN ('CARGO', 'BOX', 'WING_BODY', 'REFRIGERATED', 'FREEZER',
        'REFRIGERATED_WING_BODY', 'FREEZER_WING_BODY', 'DUAL_TEMP_BOX', 'DUAL_TEMP_WING_BODY'));
COMMENT ON COLUMN public.vehicles.vehicle_type
    IS 'CARGO / BOX / WING_BODY / REFRIGERATED / FREEZER / REFRIGERATED_WING_BODY / FREEZER_WING_BODY / DUAL_TEMP_BOX / DUAL_TEMP_WING_BODY. DUAL_TEMP는 요청별 냉장·냉동 온도 조절 가능';
COMMIT;
