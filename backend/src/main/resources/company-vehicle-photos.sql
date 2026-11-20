CREATE TABLE IF NOT EXISTS company_vehicle_photos (
    vehicle_id bigint PRIMARY KEY REFERENCES vehicles(vehicle_id),
    image_bytes bytea NOT NULL,
    content_type varchar(50) NOT NULL,
    updated_at timestamp NOT NULL DEFAULT localtimestamp
);
