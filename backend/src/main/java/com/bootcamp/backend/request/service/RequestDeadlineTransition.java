package com.bootcamp.backend.request.service;

import java.time.LocalDateTime;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.ShipmentApplicationRepository;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.history.service.StatusHistoryService;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.recurring.repository.RecurringShipmentOfferRepository;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.repository.ShipmentRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class RequestDeadlineTransition {
    private final com.bootcamp.backend.vehicle.service.CompanyVehicleLoanService vehicleLoans;
    public static final String REASON = "상차 예정 시각까지 배차가 확정되지 않아 자동 취소되었습니다.";
    private final ShipmentRepository shipments;
    private final ShipmentAssignmentRepository assignments;
    private final ShipmentApplicationRepository applications;
    private final RecurringShipmentOfferRepository offers;
    private final StatusHistoryService history;
    private final NotificationService notifications;

    /** Match selection/reopening lock order: group anchor, request, offer, applications. */
    @Transactional
    public boolean cancelIfDue(Long id, LocalDateTime now) {
        var group = shipments.findGroupIdById(id);
        if (group != null) shipments.findByIdForUpdate(shipments.findAnchorIdInGroup(group));
        var shipment = shipments.findByIdForUpdate(id).orElse(null);
        return shipment != null && closeLocked(shipment, now, true);
    }

    /** Also called immediately after a rejection/cancellation reopens an already expired request. */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean closeLocked(Shipment shipment, LocalDateTime now, boolean notifyOwner) {
        if (shipment.getStatus() != ShipmentStatus.REQUESTED || shipment.getPickupAt().isAfter(now)) return false;
        if (assignments.existsByShipment_ShipmentIdAndStatusIn(shipment.getShipmentId(), ShipmentAssignment.IN_PROGRESS)) return false;
        offers.findPendingByShipmentId(shipment.getShipmentId()).ifPresent(ref ->
            offers.findByIdForUpdate(ref.getOfferId()).ifPresent(offer -> {
                offer.cancel(now);
                notifications.send(offer.getDriver().getUser().getUserId(), NotificationType.SHIPMENT_STATUS_CHANGED,
                    "운송 요청이 자동 취소되었습니다", REASON, shipment.getShipmentId());
            }));
        for (var application : applications.findOtherPendingForUpdate(shipment.getShipmentId(), 0L)) {
            // Unselected legacy applications can have no vehicle; REJECTED preserves those records legally.
            application.reject(REASON, null, now);
            notifications.send(application.getDriver().getUser().getUserId(), NotificationType.APPLICATION_REJECTED,
                "지원한 요청이 마감되었습니다", REASON, shipment.getShipmentId());
        }
        shipment.cancelByRequester();
        vehicleLoans.cancelUnstarted(shipment.getShipmentId(),null,REASON);
        history.recordShipment(shipment, ShipmentStatus.REQUESTED, null, REASON);
        if (notifyOwner) notifications.send(shipment.getSenderUser().getUserId(), NotificationType.SHIPMENT_STATUS_CHANGED,
            "운송 요청이 자동 취소되었습니다", "요청 " + shipment.getShipmentId() + ": " + REASON, shipment.getShipmentId());
        return true;
    }
}
