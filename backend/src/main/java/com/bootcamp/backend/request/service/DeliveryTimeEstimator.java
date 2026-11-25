package com.bootcamp.backend.request.service;

import java.time.LocalDateTime;
import java.util.List;
import com.bootcamp.backend.request.dto.ShipmentCreateRequest;
import com.bootcamp.backend.request.service.CargoAllocation.CargoPlan;

/** Delivery ETA only: exclude the return leg; add one hour of working allowance. */
public final class DeliveryTimeEstimator {
    private DeliveryTimeEstimator() {}
    public static LocalDateTime estimate(ShipmentCreateRequest req, RoadRouteService.AddressRoute route,
            List<Integer> stopIndexes, CargoPlan allocation) {
        int firstPickup=allocation==null ? 0 : allocation.rows().stream().mapToInt(CargoAllocation.CargoRow::pickupSeq).min().orElse(0);
        int position=firstPickup==0 || firstPickup>req.getStops().size() ? 0 : stopIndexes.indexOf(firstPickup-1)+1;
        return estimateRoute(req.getPickupAt(),stopIndexes.stream().map(i -> req.getStops().get(i).scheduledAt()).toList(),route,position);
    }
    public static LocalDateTime estimateRoute(LocalDateTime pickupAt,List<LocalDateTime> waypointTimes,
            RoadRouteService.AddressRoute route,int position) {
        LocalDateTime at=position>0 && position<=waypointTimes.size() && waypointTimes.get(position-1)!=null
            ? waypointTimes.get(position-1) : pickupAt;
        var times=route.distance().segmentSeconds();
        for(int i=position;i<route.points().size()-1;i++) {
            long seconds;
            if(i<times.size()) seconds=times.get(i);
            else {
                // Compatibility with distance-only saved/test routes: conservative 50 km/h.
                var meters=route.distance().segmentMeters();
                long distance=meters.size()>=route.points().size()-1 ? meters.get(i)
                    : route.distance().distanceMeters()/(route.points().size()-1);
                seconds=(long)Math.ceil(distance*3600.0/50000);
            }
            at=at.plusSeconds(seconds);
            if(i<waypointTimes.size()) {
                var scheduled=waypointTimes.get(i);
                if(scheduled!=null && scheduled.isAfter(at)) at=scheduled;
            }
        }
        // Round upwards to whole minutes so the form and persisted value agree.
        at=at.plusHours(1);
        return at.getSecond()==0 && at.getNano()==0 ? at : at.plusMinutes(1).withSecond(0).withNano(0);
    }
}
