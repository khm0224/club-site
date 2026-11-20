CREATE TABLE IF NOT EXISTS company_vehicle_reservations (
  reservation_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  shipment_id bigint NOT NULL UNIQUE REFERENCES shipments(shipment_id),
  vehicle_id bigint NOT NULL REFERENCES vehicles(vehicle_id),
  starts_at timestamp NOT NULL,
  ends_at timestamp NOT NULL,
  created_at timestamp NOT NULL DEFAULT localtimestamp,
  CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS ix_company_vehicle_reservation_window
ON company_vehicle_reservations(vehicle_id,starts_at,ends_at);
