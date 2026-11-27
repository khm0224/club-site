-- =====================================================================
-- fee_결제_수금_마이그레이션.sql  (fee 브랜치: 선불 · 후불 · 착불 수금 + 수수료 10%)
-- shipments 에 수금 칸 3개를 더합니다. 모두 NULL 허용 → 이 칸을 모르는 dev 브랜치 서버(ddl-auto=validate)도 그대로 뜹니다.
--   payment_status : NULL(청구 전) / WAITING(입금 대기) / PAID(입금 완료)
--   paid_at        : 관리자가 입금을 확인한 시각
--   payment_token  : 착불 청구 링크(/pay/{token}) 토큰. 착불만
-- 여러 번 실행해도 안전합니다 (IF NOT EXISTS · 제약 이름 확인).
-- 실행 예: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/fee_결제_수금_마이그레이션.sql
--          또는 Supabase SQL Editor 에 통째로 붙여 실행
-- =====================================================================
BEGIN;

ALTER TABLE shipments ADD COLUMN IF NOT EXISTS payment_status varchar(20);
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS paid_at timestamp;
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS payment_token varchar(40);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_shipment_payment_status') THEN
    ALTER TABLE shipments ADD CONSTRAINT chk_shipment_payment_status
      CHECK (payment_status IS NULL OR payment_status IN ('WAITING', 'PAID'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_shipment_paid_at') THEN
    ALTER TABLE shipments ADD CONSTRAINT chk_shipment_paid_at
      CHECK ((payment_status = 'PAID') = (paid_at IS NOT NULL) OR payment_status IS NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_shipment_payment_token') THEN
    ALTER TABLE shipments ADD CONSTRAINT uq_shipment_payment_token UNIQUE (payment_token);
  END IF;
END $$;

COMMENT ON COLUMN shipments.payment_status IS '수금 상태 (fee): NULL 청구 전 / WAITING 입금 대기 / PAID 입금 완료. 선불은 등록 때 WAITING(입금 확인 전 모집 안 함), 착불은 하차 완료 때, 인수증 후불은 완료 확인 때 WAITING';
COMMENT ON COLUMN shipments.paid_at IS '관리자가 입금을 확인한 시각 (fee)';
COMMENT ON COLUMN shipments.payment_token IS '착불 청구 링크 토큰 32자 (fee). 받는 회사가 로그인 없이 /pay/{token} 으로 금액 · 계좌를 봄';

-- 기존 데이터 채우기
-- 1) 착불 요청: 청구 링크 토큰
UPDATE shipments SET payment_token = replace(gen_random_uuid()::text, '-', '')
 WHERE payment_method = 'COD' AND payment_token IS NULL;
-- 2) 이미 정산이 만들어진(완료 확인된) 요청: 지급까지 끝났으면 입금 완료로, 아니면 입금 대기로
UPDATE shipments s SET payment_status = 'PAID', paid_at = coalesce(st.paid_at, st.created_at)
  FROM settlements st
 WHERE st.shipment_id = s.shipment_id AND st.status = 'PAID' AND s.payment_status IS NULL;
UPDATE shipments s SET payment_status = 'WAITING'
 WHERE s.payment_status IS NULL AND EXISTS (SELECT 1 FROM settlements st WHERE st.shipment_id = s.shipment_id);
-- 3) 하차까지 끝난 착불: 입금 대기
UPDATE shipments SET payment_status = 'WAITING'
 WHERE payment_status IS NULL AND payment_method = 'COD' AND status IN ('DELIVERED', 'COMPLETED');
-- (이미 모집 중인 선불 요청은 그대로 둠 → 기존 요청이 기사 목록에서 갑자기 사라지지 않게. 새 선불 요청부터 입금 확인 후 모집)

COMMIT;
