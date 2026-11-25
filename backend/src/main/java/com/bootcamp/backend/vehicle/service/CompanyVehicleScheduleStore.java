package com.bootcamp.backend.vehicle.service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Read-only calendar projection. Reservation buffers are not transport estimates. */
@Repository
@RequiredArgsConstructor
public class CompanyVehicleScheduleStore {
    private final JdbcTemplate jdbc;
    public record Entry(Long shipmentId, String shipmentStatus, String assignmentStatus,
            String pickupAddress, String deliveryAddress, LocalDateTime pickupAt,
            LocalDateTime deliveryAt, LocalDateTime deliveryDueAt, LocalDateTime pickedUpAt,
            LocalDateTime deliveredAt, String driver, String cargoType, String cargoDescription,
            BigDecimal cargoWeightKg, LocalDateTime requestedAt, LocalDateTime assignedAt,
            LocalDateTime acceptedAt, boolean canViewRequest, String deliveryTimeSource,
            String vehicleLoanStatus,LocalDateTime vehicleReturnDueAt,LocalDateTime vehicleReturnedAt,
            String vehicleReturnAddress,LocalDateTime vehicleReturnWorkEndsAt,LocalDateTime vehicleReturnStartedAt,String vehicleReturnFromAddress) {}

    public List<Entry> find(Long vehicleId, Long userId, LocalDateTime from, LocalDateTime to) {
        return jdbc.query("""
            select s.*, a.status as assignment_status, a.picked_up_at, a.delivered_at,
                   a.assigned_at, a.accepted_at, u.name as driver_name, e.source as delivery_time_source,
                   coalesce(s.delivery_at,e.automatic_delivery_at) as estimated_delivery_at,
                   l.status as loan_status,l.return_due_at,l.return_confirmed_at,l.return_address,l.return_started_at,l.return_from_address,
                   l.automatic_return_at - l.return_duration_seconds * interval '1 second'
                     - l.return_buffer_minutes * interval '1 minute' as loan_work_ends_at
            from shipments s
            left join shipment_delivery_estimates e on e.shipment_id=s.shipment_id
            left join lateral (select * from company_vehicle_loans loan where loan.shipment_id=s.shipment_id
                and loan.vehicle_id=? order by loan.loan_id desc limit 1) l on true
            left join company_vehicle_reservations r on r.shipment_id=s.shipment_id and r.vehicle_id=?
            left join lateral (
                select j.* from shipment_assignments j
                where j.shipment_id=s.shipment_id and j.vehicle_id=?
                order by j.shipment_assignment_id desc limit 1
            ) a on true
            left join drivers d on d.driver_id=a.driver_id
            left join users u on u.user_id=d.user_id
            where (r.vehicle_id is not null or a.shipment_assignment_id is not null)
              and coalesce(a.picked_up_at,s.pickup_at) < ?
              and (greatest(coalesce(a.delivered_at,s.delivery_at,e.automatic_delivery_at),l.return_due_at,l.return_confirmed_at) > ?
                   or (l.status in ('IN_USE','RETURNING','RETURN_PENDING'))
                   or coalesce(a.picked_up_at,s.pickup_at) >= ?
                   or (a.delivered_at is null and (coalesce(s.delivery_at,e.automatic_delivery_at) is null or coalesce(s.delivery_at,e.automatic_delivery_at) <= coalesce(a.picked_up_at,s.pickup_at))
                       and s.status not in ('CANCELLED','COMPLETED','DELIVERED')
                       and coalesce(a.status,'REQUESTED') not in ('CANCELLED','REJECTED','COMPLETED','DELIVERED')))
            order by coalesce(a.picked_up_at,s.pickup_at), s.shipment_id
            """, (rs, row) -> new Entry(rs.getLong("shipment_id"), rs.getString("status"),
                rs.getString("assignment_status"), rs.getString("pickup_address"), rs.getString("delivery_address"),
                rs.getObject("pickup_at", LocalDateTime.class), rs.getObject("estimated_delivery_at", LocalDateTime.class),
                rs.getObject("delivery_due_at", LocalDateTime.class), rs.getObject("picked_up_at", LocalDateTime.class),
                rs.getObject("delivered_at", LocalDateTime.class), rs.getString("driver_name"), rs.getString("cargo_type"),
                rs.getString("cargo_description"), rs.getBigDecimal("cargo_weight_kg"),
                rs.getObject("requested_at", LocalDateTime.class), rs.getObject("assigned_at", LocalDateTime.class),
                rs.getObject("accepted_at", LocalDateTime.class), userId.equals(rs.getObject("sender_user_id", Long.class)),rs.getString("delivery_time_source"),
                rs.getString("loan_status"),rs.getObject("return_due_at",LocalDateTime.class),rs.getObject("return_confirmed_at",LocalDateTime.class),
                rs.getString("return_address"),rs.getObject("loan_work_ends_at",LocalDateTime.class),rs.getObject("return_started_at",LocalDateTime.class),rs.getString("return_from_address")),
            vehicleId, vehicleId, vehicleId, to, from, from);
    }
}
