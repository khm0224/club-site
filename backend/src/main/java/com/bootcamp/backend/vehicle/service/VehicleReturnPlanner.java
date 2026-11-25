package com.bootcamp.backend.vehicle.service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import org.springframework.stereotype.Service;
import lombok.RequiredArgsConstructor;
import jakarta.validation.constraints.*;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.service.*;
import com.bootcamp.backend.request.dto.ShipmentCreateRequest;
import com.bootcamp.backend.request.entity.TripType;

/** Return driving affects custody and reservations only, never the freight quote. */
@Service
@RequiredArgsConstructor
public class VehicleReturnPlanner {
    private final RoadRouteService roads;
    public static final int BUFFER_MINUTES = 60;
    public record Settings(Boolean handoverSameAsPickup, @Size(max=255) String handoverAddress,
        @Size(max=255) String handoverDetailAddress, Boolean returnSameAsHandover,
        @Size(max=255) String returnAddress, @Size(max=255) String returnDetailAddress,
        LocalDateTime manualReturnDueAt, @Size(max=100) String contactName,
        @Size(max=30) String contactPhone, @Size(max=200) String instructions) {}
    public record Preview(String handoverAddress, RoadRouteService.Point handoverPoint,
        String returnAddress, RoadRouteService.Point returnPoint,
        String originAddress, RoadRouteService.Point originPoint, LocalDateTime workCompletedAt,
        BigDecimal distanceKm, long durationSeconds, int bufferMinutes,
        LocalDateTime minimumAt, LocalDateTime returnDueAt) {}

    public Map<Integer,Preview> prepare(ShipmentCreateRequest req,List<RegistrationQuoteService.VehiclePlan> plans) {
        var result=new HashMap<Integer,Preview>();
        if(req.getProvidedVehicles()==null) return result;
        for(var selection:req.getProvidedVehicles()) {
            if(selection==null || selection.returnSettings()==null) continue; // legacy clients retain existing behavior
            int index=selection.vehicleNumber()-1;
            if(index<0 || index>=plans.size() || result.containsKey(index+1))
                throw BusinessException.badRequest("인수·반납 조건의 운송 계획을 확인해 주세요.");
            var plan=plans.get(index);
            var completion=req.getDeliveryAt()!=null ? req.getDeliveryAt()
                : DeliveryTimeEstimator.estimate(req,plan.route(),plan.stopIndexes(),plan.allocation());
            var preview=calculate(selection.returnSettings(),req.getPickupAddress(),req.getDeliveryAddress(),
                req.getTripType()==TripType.ROUND_TRIP,plan.route(),completion);
            if(preview.returnDueAt().isBefore(preview.minimumAt()))
                throw BusinessException.badRequest("반납 기한은 자동 계산된 최소 시각 "+preview.minimumAt()+" 이전으로 지정할 수 없습니다.");
            result.put(index+1,preview);
        }
        return result;
    }

    public Preview calculate(Settings settings,String pickup,String delivery,boolean roundTrip,
            RoadRouteService.AddressRoute freightRoute,LocalDateTime deliveryAt) {
        String handover=Boolean.FALSE.equals(settings.handoverSameAsPickup()) ? address(settings.handoverAddress()) : address(pickup);
        String target=Boolean.FALSE.equals(settings.returnSameAsHandover()) ? address(settings.returnAddress()) : handover;
        var handoverPoint=handover.equals(pickup.trim()) ? freightRoute.points().getFirst() : roads.pointForAddress(handover);
        var targetPoint=target.equals(handover) ? handoverPoint
            : target.equals(delivery.trim()) ? freightRoute.points().getLast() : roads.pointForAddress(target);
        // Round-trip transport already includes the trip back to its pickup point. Do not add that leg twice.
        String origin=roundTrip ? pickup.trim() : delivery.trim();
        var originPoint=roundTrip ? freightRoute.points().getFirst() : freightRoute.points().getLast();
        var completion=deliveryAt;
        if(roundTrip) completion=completion.plusSeconds(DeliveryTimeEstimator.segmentSeconds(freightRoute,freightRoute.points().size()-1)).plusHours(1);
        long meters=0,seconds=0;
        if(!originPoint.equals(targetPoint)) {
            var distance=roads.distance(new RoadRouteService.RouteRequest(List.of(originPoint,targetPoint),false)).getData();
            meters=distance.distanceMeters();
            seconds=distance.segmentSeconds().isEmpty() ? (long)Math.ceil(meters*3600.0/50000)
                : distance.segmentSeconds().stream().mapToLong(Long::longValue).sum();
        }
        var minimum=completion.plusSeconds(seconds).plusMinutes(BUFFER_MINUTES);
        if(minimum.getSecond()!=0 || minimum.getNano()!=0) minimum=minimum.plusMinutes(1).withSecond(0).withNano(0);
        return new Preview(handover,handoverPoint,target,targetPoint,origin,originPoint,completion,
            BigDecimal.valueOf(meters,3),seconds,BUFFER_MINUTES,minimum,
            settings.manualReturnDueAt()==null ? minimum : settings.manualReturnDueAt());
    }
    private static String address(String value) {
        if(value==null || value.isBlank() || value.length()>255)
            throw BusinessException.badRequest("차량 인수·반납 주소를 검색해 선택해 주세요.");
        return value.trim();
    }
}
