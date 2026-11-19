-- 과거 ver18(왕복 패치 미적용) DB 전용 이력입니다.
-- 현재 화물_ver18.sql에는 이미 통합되어 있으므로 새 DB에는 실행하지 않습니다.
-- 포장 10종 변경은 포함하지 않습니다. 현재 기준은 db/README.md 참조.

BEGIN;

-- 예상 복귀 일시: 현재 미사용
ALTER TABLE public.shipments
    ADD COLUMN return_at timestamp without time zone;

-- 화물별 복귀지 하차 여부
-- false: 기존 납품 화물
-- true: 출발지로 가져오는 회수 화물
ALTER TABLE public.shipment_cargo_items
    ADD COLUMN returns_to_origin boolean NOT NULL DEFAULT false;

ALTER TABLE public.shipment_cargo_items
    ADD CONSTRAINT chk_cargo_item_return_route
    CHECK (
        NOT returns_to_origin
        OR delivery_stop_id IS NULL
    );

COMMENT ON COLUMN public.shipment_cargo_items.returns_to_origin IS
    'true이면 출발지 복귀 시 하차. 상차 경유지 ID가 NULL이면 최종 납품지에서 상차한다.';

-- 기존 운행 역할에 RETURN 허용
ALTER TABLE public.shipment_stop_executions
    DROP CONSTRAINT chk_execution_role,
    DROP CONSTRAINT chk_execution_stop,
    DROP CONSTRAINT chk_execution_delivery_receiver;

ALTER TABLE public.shipment_stop_executions
    ADD CONSTRAINT chk_execution_role
    CHECK (
        visit_role IN ('PICKUP', 'STOP', 'DELIVERY', 'RETURN')
    ),

    ADD CONSTRAINT chk_execution_stop
    CHECK (
        (visit_role = 'STOP' AND stop_id IS NOT NULL)
        OR
        (
            visit_role IN ('PICKUP', 'DELIVERY', 'RETURN')
            AND stop_id IS NULL
        )
    ),

    ADD CONSTRAINT chk_execution_delivery_receiver
    CHECK (
        visit_role NOT IN ('DELIVERY', 'RETURN')
        OR completed_at IS NULL
        OR length(trim(coalesce(receiver_name, ''))) > 0
    );

CREATE UNIQUE INDEX ux_assignment_return_execution
    ON public.shipment_stop_executions (shipment_assignment_id)
    WHERE visit_role = 'RETURN';

-- delivery_*는 납품지 C, 복귀 위치는 pickup_*의 A 사용
ALTER TABLE public.shipments
    DROP CONSTRAINT chk_shipment_round_trip_return;

COMMENT ON COLUMN public.shipments.delivery_due_at IS
    '전체 운송 완료 기한. 편도는 납품 기한, 왕복은 출발지 복귀 기한.';

COMMENT ON COLUMN public.shipments.return_at IS
    '예상 복귀 일시. 현재 미사용으로 NULL 유지.';

COMMIT;