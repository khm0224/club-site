CREATE TABLE IF NOT EXISTS shipment_delivery_estimates (
    shipment_id bigint PRIMARY KEY REFERENCES shipments(shipment_id) ON DELETE CASCADE,
    automatic_delivery_at timestamp,
    source varchar(10) NOT NULL CHECK (source IN ('AUTO','MANUAL'))
);
