-- 기존 ver18(왕복·포장 10종 통합본)에 신고·제재만 추가. 한 번만 실행.
-- 이미 reports/user_sanctions가 있는 공유 DB에는 재실행하지 않습니다.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE public."reports" (
  "report_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "reporter_user_id" bigint NOT NULL,
  "reported_user_id" bigint NOT NULL,
  "shipment_id" bigint NOT NULL,
  "shipment_assignment_id" bigint NOT NULL,
  "reason_code" varchar(30) NOT NULL,
  "description" text NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'RECEIVED',
  "admin_memo" text,
  "handled_by_user_id" bigint,
  "handled_at" timestamp,
  "created_at" timestamp NOT NULL,
  CONSTRAINT "chk_report_reason" CHECK (reason_code IN ('NO_SHOW', 'LATE', 'CARGO_DAMAGE', 'WRONG_INFO', 'PAYMENT', 'ABUSE', 'OTHER')),
  CONSTRAINT "chk_report_status" CHECK (status IN ('RECEIVED', 'IN_REVIEW', 'ACTION_TAKEN', 'DISMISSED')),
  CONSTRAINT "chk_report_not_self" CHECK (reporter_user_id <> reported_user_id),
  CONSTRAINT "chk_report_description" CHECK (length(trim(description)) >= 10),
  CONSTRAINT "chk_report_handled" CHECK ((status IN ('ACTION_TAKEN', 'DISMISSED')) = (handled_at IS NOT NULL AND handled_by_user_id IS NOT NULL))
);

CREATE UNIQUE INDEX "ux_report_once" ON public."reports" ("reporter_user_id", "shipment_assignment_id");
CREATE INDEX ON public."reports" ("status", "created_at");
CREATE INDEX ON public."reports" ("reported_user_id", "created_at");

ALTER TABLE public."reports" ADD FOREIGN KEY ("reporter_user_id") REFERENCES public."users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE public."reports" ADD FOREIGN KEY ("reported_user_id") REFERENCES public."users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE public."reports" ADD FOREIGN KEY ("handled_by_user_id") REFERENCES public."users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE public."reports" ADD FOREIGN KEY ("shipment_assignment_id", "shipment_id") REFERENCES public."shipment_assignments" ("shipment_assignment_id", "shipment_id") DEFERRABLE INITIALLY IMMEDIATE;

CREATE TABLE public."user_sanctions" (
  "sanction_id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "user_id" bigint NOT NULL,
  "report_id" bigint,
  "sanction_type" varchar(20) NOT NULL,
  "reason" text NOT NULL,
  "starts_at" timestamp NOT NULL,
  "ends_at" timestamp,
  "created_by_user_id" bigint NOT NULL,
  "created_at" timestamp NOT NULL,
  "revoked_at" timestamp,
  "revoked_by_user_id" bigint,
  "revoke_reason" text,
  "appeal_text" text,
  "appealed_at" timestamp,
  "appeal_reply" text,
  "appeal_replied_at" timestamp,
  CONSTRAINT "chk_sanction_type" CHECK (sanction_type IN ('WARNING', 'SUSPENSION', 'BAN')),
  CONSTRAINT "chk_sanction_period_required" CHECK ((sanction_type = 'SUSPENSION') = (ends_at IS NOT NULL)),
  CONSTRAINT "chk_sanction_period" CHECK (ends_at IS NULL OR ends_at > starts_at),
  CONSTRAINT "chk_sanction_revoke" CHECK ((revoked_at IS NULL) = (revoked_by_user_id IS NULL)),
  CONSTRAINT "chk_sanction_appeal" CHECK ((appeal_text IS NULL) = (appealed_at IS NULL)),
  CONSTRAINT "chk_sanction_appeal_reply" CHECK (appeal_replied_at IS NULL OR appealed_at IS NOT NULL)
);

CREATE INDEX ON public."user_sanctions" ("user_id", "sanction_type", "ends_at");

ALTER TABLE public."user_sanctions" ADD FOREIGN KEY ("user_id") REFERENCES public."users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE public."user_sanctions" ADD FOREIGN KEY ("report_id") REFERENCES public."reports" ("report_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE public."user_sanctions" ADD FOREIGN KEY ("created_by_user_id") REFERENCES public."users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE public."user_sanctions" ADD FOREIGN KEY ("revoked_by_user_id") REFERENCES public."users" ("user_id") DEFERRABLE INITIALLY IMMEDIATE;

CREATE UNIQUE INDEX ux_sanction_active_ban ON public.user_sanctions (user_id) WHERE sanction_type = 'BAN' AND revoked_at IS NULL;

-- 공유 DB 조회에서 확인한 RLS 상태. 접근 정책은 아직 없음.
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sanctions ENABLE ROW LEVEL SECURITY;

COMMIT;
