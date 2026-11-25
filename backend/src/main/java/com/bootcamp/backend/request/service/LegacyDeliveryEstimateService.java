package com.bootcamp.backend.request.service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.ArrayList;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.repository.*;
import com.bootcamp.backend.request.entity.ShipmentStatus;

/** Lazy calendar cache for older requests. Never overwrites a manually specified time. */
@Service
@RequiredArgsConstructor
public class LegacyDeliveryEstimateService {
    private final ShipmentRepository shipments;
    private final ShipmentStopRepository stops;
    private final ShipmentCargoItemRepository cargo;
    private final RoadRouteService roads;
    private final RegistrationTransactions transactions;
    private final DeliveryEstimateStore estimates;
    private record Snapshot(LocalDateTime pickupAt,List<LocalDateTime> waypointTimes,
        List<RoadRouteService.Point> points,int firstPickup) {}

    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public void cache(Long shipmentId) {
        var snapshot=transactions.read(() -> snapshot(shipmentId));
        if(snapshot==null) return;
        // External directions call is outside a database transaction. No return leg is included.
        var distance=roads.distance(new RoadRouteService.RouteRequest(snapshot.points(),false)).getData();
        var at=DeliveryTimeEstimator.estimateRoute(snapshot.pickupAt(),snapshot.waypointTimes(),
            new RoadRouteService.AddressRoute(distance,snapshot.points()),snapshot.firstPickup());
        transactions.write(() -> { estimates.cacheMissing(shipmentId,at); return null; });
    }
    private Snapshot snapshot(Long id) {
        var s=shipments.findById(id).orElse(null);
        if(s==null || s.getDeliveryAt()!=null || estimates.find(id)!=null
            || !java.util.EnumSet.of(ShipmentStatus.REQUESTED,ShipmentStatus.ASSIGNED,ShipmentStatus.PICKED_UP).contains(s.getStatus())) return null;
        var visits=stops.findByShipment_ShipmentIdOrderBySeqAsc(id);
        var points=new ArrayList<RoadRouteService.Point>();
        if(s.getPickupLat()==null || s.getPickupLng()==null || s.getDeliveryLat()==null || s.getDeliveryLng()==null)
            throw BusinessException.badRequest("예상 하차 계산에 필요한 위치 정보가 없습니다.");
        points.add(new RoadRouteService.Point(s.getPickupLat().doubleValue(),s.getPickupLng().doubleValue()));
        for(var stop:visits) {
            if(stop.getLat()==null || stop.getLng()==null) throw BusinessException.badRequest("경유지 위치 정보가 없습니다.");
            points.add(new RoadRouteService.Point(stop.getLat().doubleValue(),stop.getLng().doubleValue()));
        }
        points.add(new RoadRouteService.Point(s.getDeliveryLat().doubleValue(),s.getDeliveryLng().doubleValue()));
        var items=cargo.findByShipment_ShipmentIdOrderByCargoItemIdAsc(id);
        int first=items.stream().mapToInt(item -> {
            if(item.getPickupStop()==null) return item.isReturnsToOrigin() ? points.size()-1 : 0;
            for(int i=0;i<visits.size();i++) if(visits.get(i).getStopId().equals(item.getPickupStop().getStopId())) return i+1;
            return 0;
        }).min().orElse(0);
        if(first==points.size()-1) first=0;
        return new Snapshot(s.getPickupAt(),visits.stream().map(v -> v.getScheduledAt()).toList(),List.copyOf(points),first);
    }
}
