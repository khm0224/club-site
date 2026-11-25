-- Already provisioned installations keep their existing table and constraints.
CREATE TABLE IF NOT EXISTS public.company_vehicle_loans (
  loan_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shipment_id bigint NOT NULL REFERENCES shipments(shipment_id),
  reservation_id bigint REFERENCES company_vehicle_reservations(reservation_id) ON DELETE SET NULL,
  shipment_assignment_id bigint UNIQUE REFERENCES shipment_assignments(shipment_assignment_id),
  vehicle_id bigint REFERENCES vehicles(vehicle_id),
  driver_id bigint REFERENCES drivers(driver_id),
  owner_company_id bigint NOT NULL REFERENCES companies(company_id),
  created_by_user_id bigint NOT NULL REFERENCES users(user_id),
  handover_address varchar(255) NOT NULL,
  handover_detail_address varchar(255),
  handover_lat numeric(10,7) NOT NULL, handover_lng numeric(10,7) NOT NULL,
  return_address varchar(255) NOT NULL, return_detail_address varchar(255),
  return_lat numeric(10,7) NOT NULL, return_lng numeric(10,7) NOT NULL,
  return_contact_name varchar(100), return_contact_phone varchar(30), return_instructions text,
  return_from_address varchar(255), return_from_lat numeric(10,7), return_from_lng numeric(10,7),
  return_waypoints jsonb NOT NULL DEFAULT '[]',
  return_distance_km numeric(12,3) CHECK (return_distance_km>=0),
  return_duration_seconds bigint CHECK (return_duration_seconds>=0),
  return_buffer_minutes integer NOT NULL DEFAULT 0 CHECK (return_buffer_minutes>=0),
  planned_handover_at timestamp NOT NULL,
  automatic_return_at timestamp, manual_return_at timestamp,
  expected_return_at timestamp GENERATED ALWAYS AS (coalesce(manual_return_at,automatic_return_at)) STORED,
  return_due_at timestamp,
  handed_over_at timestamp, return_started_at timestamp, return_reported_at timestamp,
  return_reported_by_user_id bigint REFERENCES users(user_id),
  returned_at timestamp, return_confirmed_at timestamp,
  return_confirmed_by_user_id bigint REFERENCES users(user_id), return_hold_reason text,
  status varchar(30) NOT NULL DEFAULT 'RESERVED'
    CHECK (status IN ('RESERVED','IN_USE','RETURNING','RETURN_PENDING','RETURNED','CANCELLED')),
  cancelled_at timestamp, cancelled_by_user_id bigint REFERENCES users(user_id), cancellation_reason text,
  created_at timestamp NOT NULL DEFAULT localtimestamp, updated_at timestamp NOT NULL DEFAULT localtimestamp,
  CHECK (automatic_return_at IS NULL OR automatic_return_at>=planned_handover_at),
  CHECK (manual_return_at IS NULL OR manual_return_at>=planned_handover_at),
  CHECK (return_due_at IS NULL OR return_due_at>=planned_handover_at),
  CHECK (return_started_at IS NULL OR (handed_over_at IS NOT NULL AND return_started_at>=handed_over_at)),
  CHECK (return_reported_at IS NULL OR (return_started_at IS NOT NULL AND return_reported_at>=return_started_at)),
  CHECK (returned_at IS NULL OR (handed_over_at IS NOT NULL AND returned_at>=handed_over_at)),
  CHECK (status NOT IN ('IN_USE','RETURNING','RETURN_PENDING','RETURNED') OR
    (vehicle_id IS NOT NULL AND driver_id IS NOT NULL AND shipment_assignment_id IS NOT NULL AND handed_over_at IS NOT NULL)),
  CHECK (status<>'RETURNED' OR (returned_at IS NOT NULL AND return_confirmed_at IS NOT NULL AND return_confirmed_by_user_id IS NOT NULL)),
  CHECK (status<>'CANCELLED' OR (handed_over_at IS NULL AND cancelled_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_vehicle_loan_open_shipment ON company_vehicle_loans(shipment_id)
  WHERE status IN ('RESERVED','IN_USE','RETURNING','RETURN_PENDING');
CREATE UNIQUE INDEX IF NOT EXISTS ux_vehicle_loan_active_vehicle ON company_vehicle_loans(vehicle_id)
  WHERE status IN ('IN_USE','RETURNING','RETURN_PENDING');
CREATE INDEX IF NOT EXISTS ix_vehicle_loan_company_status ON company_vehicle_loans(owner_company_id,status,expected_return_at);
CREATE INDEX IF NOT EXISTS ix_vehicle_loan_driver_status ON company_vehicle_loans(driver_id,status);
CREATE INDEX IF NOT EXISTS ix_vehicle_loan_vehicle_history ON company_vehicle_loans(vehicle_id,created_at);
ALTER TABLE company_vehicle_loans ENABLE ROW LEVEL SECURITY;
