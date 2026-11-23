package com.bootcamp.backend.vehicle.entity;

import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.Subselect;
import org.hibernate.annotations.Synchronize;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;

/** Existing JDBC-managed reservations, exposed only for request grouping queries. */
@Entity
@Immutable
@Subselect("select shipment_id, vehicle_id from company_vehicle_reservations")
@Synchronize("company_vehicle_reservations")
public class CompanyVehicleReservationView {
    @Id
    @Column(name = "shipment_id")
    private Long shipmentId;

    @Column(name = "vehicle_id")
    private Long vehicleId;

    protected CompanyVehicleReservationView() {}
}
