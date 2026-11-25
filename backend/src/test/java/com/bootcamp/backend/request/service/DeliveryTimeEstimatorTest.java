package com.bootcamp.backend.request.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.time.LocalDateTime;
import java.util.List;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import com.bootcamp.backend.request.dto.*;
import com.bootcamp.backend.request.entity.*;

class DeliveryTimeEstimatorTest {
    ShipmentCreateRequest request() {
        var req=new ShipmentCreateRequest();
        ReflectionTestUtils.setField(req,"pickupAt",LocalDateTime.of(2030,1,1,23,0));
        return req;
    }
    RoadRouteService.AddressRoute route(List<Long> seconds,int points) {
        return new RoadRouteService.AddressRoute(new RoadRouteService.Distance(100000,List.of(50000L,50000L),seconds),
            java.util.stream.IntStream.range(0,points).mapToObj(i -> new RoadRouteService.Point(37+i*.01,127)).toList());
    }
    @Test void usesProviderSecondsAndOneHourAndCrossesMidnight() {
        var result=DeliveryTimeEstimator.estimate(request(),route(List.of(5401L),2),List.of(),null);
        assertEquals(LocalDateTime.of(2030,1,2,1,31),result);
    }
    @Test void excludesRoundTripReturnLeg() {
        assertEquals(LocalDateTime.of(2030,1,2,1,0),
            DeliveryTimeEstimator.estimate(request(),route(List.of(3600L,20000L),2),List.of(),null));
    }
    @Test void firstPickupAtWaypointUsesWaypointTimeAndOnlyRemainingRoute() {
        var req=request();
        var stop=mock(ShipmentStopRequest.class);
        when(stop.scheduledAt()).thenReturn(LocalDateTime.of(2030,1,2,0,0));
        ReflectionTestUtils.setField(req,"stops",List.of(stop));
        var allocation=new CargoAllocation.CargoPlan(List.of(new CargoAllocation.CargoRow("화물",1,2,1,BigDecimal.ONE)),
            PackagingType.PALLET,1,BigDecimal.ONE,BigDecimal.ONE,List.of(StopType.PICKUP));
        assertEquals(LocalDateTime.of(2030,1,2,3,0),
            DeliveryTimeEstimator.estimate(req,route(List.of(18000L,7200L),3),List.of(0),allocation));
    }
    @Test void laterScheduledWaypointIsRespected() {
        var req=request();
        var stop=mock(ShipmentStopRequest.class);
        when(stop.scheduledAt()).thenReturn(LocalDateTime.of(2030,1,2,5,0));
        ReflectionTestUtils.setField(req,"stops",List.of(stop));
        assertEquals(LocalDateTime.of(2030,1,2,8,0),
            DeliveryTimeEstimator.estimate(req,route(List.of(3600L,7200L),3),List.of(0),null));
    }
}
