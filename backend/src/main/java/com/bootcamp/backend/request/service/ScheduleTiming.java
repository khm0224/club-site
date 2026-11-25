package com.bootcamp.backend.request.service;

import java.time.LocalDateTime;
import java.util.*;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.dto.ShipmentCreateRequest;

/** Same authoritative minimums for the form preview and final registration. */
public final class ScheduleTiming {
    private ScheduleTiming() {}
    public record Time(LocalDateTime minimumAt,LocalDateTime value) {}
    public record Preview(List<Time> stops,Time delivery) {}
    public static Preview calculate(LocalDateTime pickup,List<LocalDateTime> manualStops,
            LocalDateTime manualDelivery,RoadRouteService.AddressRoute original,List<RegistrationQuoteService.VehiclePlan> vehicles) {
        if(pickup==null || manualStops.size()!=original.points().size()-2)
            throw BusinessException.badRequest("상차 시각과 경유지 정보를 확인해 주세요.");
        var stopTimes=new ArrayList<Time>();
        LocalDateTime previous=pickup;
        for(int i=0;i<manualStops.size();i++) {
            var minimum=roundMinute(previous.plusSeconds(DeliveryTimeEstimator.segmentSeconds(original,i)).plusHours(1));
            var input=manualStops.get(i);
            var effective=input==null || input.isBefore(minimum) ? minimum : input;
            stopTimes.add(new Time(minimum,effective)); previous=effective;
        }
        var effectiveStops=stopTimes.stream().map(Time::value).toList();
        LocalDateTime minimumDelivery=null;
        for(var vehicle:vehicles) {
            var allocation=vehicle.allocation();
            int first=allocation==null ? 0 : allocation.rows().stream().mapToInt(CargoAllocation.CargoRow::pickupSeq).min().orElse(0);
            int position=first==0 || first>manualStops.size() ? 0 : vehicle.stopIndexes().indexOf(first-1)+1;
            var at=DeliveryTimeEstimator.estimateRoute(pickup,vehicle.stopIndexes().stream().map(effectiveStops::get).toList(),vehicle.route(),position);
            if(minimumDelivery==null || at.isAfter(minimumDelivery)) minimumDelivery=at;
        }
        if(minimumDelivery==null) minimumDelivery=DeliveryTimeEstimator.estimateRoute(pickup,effectiveStops,original,0);
        return new Preview(List.copyOf(stopTimes),new Time(minimumDelivery,
            manualDelivery==null || manualDelivery.isBefore(minimumDelivery) ? minimumDelivery : manualDelivery));
    }
    public static void apply(ShipmentCreateRequest req,RoadRouteService.AddressRoute route,List<RegistrationQuoteService.VehiclePlan> vehicles) {
        var preview=calculate(req.getPickupAt(),req.getStops().stream().map(s -> s.scheduledAt()).toList(),req.getDeliveryAt(),route,vehicles);
        for(int i=0;i<req.getStops().size();i++) {
            var input=req.getStops().get(i).scheduledAt();
            if(input!=null && input.isBefore(preview.stops().get(i).minimumAt()))
                throw BusinessException.badRequest("경유지 "+(i+1)+" 예정 시각은 자동 계산 시각 "+preview.stops().get(i).minimumAt()+" 이전으로 지정할 수 없습니다.");
        }
        if(req.getDeliveryAt()!=null && req.getDeliveryAt().isBefore(preview.delivery().minimumAt()))
            throw BusinessException.badRequest("예상 하차 시각은 자동 계산 시각 "+preview.delivery().minimumAt()+" 이전으로 지정할 수 없습니다.");
        req.resolveStopTimes(preview.stops().stream().map(Time::value).toList());
    }
    private static LocalDateTime roundMinute(LocalDateTime at) {
        return at.getSecond()==0 && at.getNano()==0 ? at : at.plusMinutes(1).withSecond(0).withNano(0);
    }
}
