-- 기존 DB용. 이미 동일한 SQL을 적용한 DB에는 추가 실행이 필요 없다.
-- 데이터의 온도·차종 조합이 새 규칙에 맞지 않으면 전체 작업이 롤백된다.
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.vehicles
    DROP CONSTRAINT IF EXISTS vehicles_vehicle_type_check,
    DROP CONSTRAINT IF EXISTS chk_vehicles_vehicle_type;
ALTER TABLE public.vehicles ADD CONSTRAINT chk_vehicles_vehicle_type
    CHECK (vehicle_type IN ('CARGO', 'BOX', 'WING_BODY', 'REFRIGERATED', 'FREEZER',
        'REFRIGERATED_WING_BODY', 'FREEZER_WING_BODY', 'DUAL_TEMP_BOX', 'DUAL_TEMP_WING_BODY'));

ALTER TABLE public.shipments
    DROP CONSTRAINT IF EXISTS shipments_required_vehicle_type_check,
    DROP CONSTRAINT IF EXISTS chk_shipment_vehicle_type,
    DROP CONSTRAINT IF EXISTS chk_shipment_temperature_vehicle;
ALTER TABLE public.shipments ADD CONSTRAINT chk_shipment_vehicle_type
    CHECK (required_vehicle_type IS NULL OR required_vehicle_type IN
        ('CARGO', 'BOX', 'WING_BODY', 'REFRIGERATED', 'FREEZER', 'REFRIGERATED_WING_BODY', 'FREEZER_WING_BODY'));
ALTER TABLE public.shipments ADD CONSTRAINT chk_shipment_temperature_vehicle
    CHECK (cargo_temperature = 'AMBIENT'
        OR (cargo_temperature = 'CHILLED' AND (required_vehicle_type IS NULL
            OR required_vehicle_type IN ('REFRIGERATED', 'REFRIGERATED_WING_BODY')))
        OR (cargo_temperature = 'FROZEN' AND (required_vehicle_type IS NULL
            OR required_vehicle_type IN ('FREEZER', 'FREEZER_WING_BODY'))));
COMMENT ON COLUMN public.vehicles.vehicle_type
    IS 'CARGO / BOX / WING_BODY / REFRIGERATED / FREEZER / REFRIGERATED_WING_BODY / FREEZER_WING_BODY / DUAL_TEMP_BOX / DUAL_TEMP_WING_BODY';
COMMENT ON COLUMN public.shipments.required_vehicle_type
    IS 'NULL은 해당 운송 온도 안에서 차종 무관. 냉장·냉동 간 대체 불가';
COMMIT;
