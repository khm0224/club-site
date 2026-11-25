package com.bootcamp.backend.vehicle;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.request.service.RoadRouteService;
import com.bootcamp.backend.vehicle.service.VehicleReturnPlanner;

class VehicleReturnPlannerTest {
    final RoadRouteService roads=mock(RoadRouteService.class);
    final VehicleReturnPlanner planner=new VehicleReturnPlanner(roads);
    final RoadRouteService.Point pickup=new RoadRouteService.Point(37,127),delivery=new RoadRouteService.Point(38,128);
    final RoadRouteService.AddressRoute route=new RoadRouteService.AddressRoute(
        new RoadRouteService.Distance(200000,List.of(100000L,100000L),List.of(3600L,7200L)),List.of(pickup,delivery));
    final LocalDateTime at=LocalDateTime.of(2030,1,1,18,0);
    VehicleReturnPlanner.Settings settings(Boolean samePickup,String handover,Boolean sameReturn,String target,LocalDateTime manual) {
        return new VehicleReturnPlanner.Settings(samePickup,handover,null,sameReturn,target,null,manual,null,null,null);
    }
    @Test void oneWayUsesFinalWorkPointAndRoundsUpDrivingPlusAnHourWithoutTrustingClientTimes() {
        when(roads.distance(any())).thenReturn(ApiResponse.ok(new RoadRouteService.Distance(50000,List.of(50000L),List.of(3601L))));
        var plan=planner.calculate(settings(null,null,null,null,at.plusHours(5)),"출발","도착",false,route,at);
        assertEquals(at.plusHours(2).plusMinutes(1),plan.minimumAt());
        assertEquals(at.plusHours(5),plan.returnDueAt());
        assertEquals(delivery,plan.originPoint()); assertEquals(pickup,plan.returnPoint());
        verify(roads).distance(new RoadRouteService.RouteRequest(List.of(delivery,pickup),false));
    }
    @Test void roundTripAlreadyReturnsToOriginAndDoesNotChargeOrRouteTheSameLegAgain() {
        var plan=planner.calculate(settings(true,null,true,null,null),"출발","도착",true,route,at);
        assertEquals(at.plusHours(3),plan.workCompletedAt()); // two-hour freight return + final work allowance
        assertEquals(at.plusHours(4),plan.minimumAt());
        assertEquals(0,plan.distanceKm().signum()); assertEquals(0,plan.durationSeconds());
        verifyNoInteractions(roads);
    }
    @Test void alternateHandoverAndReturnAddressesAreResolvedByServerAndMissingAddressesFail() {
        var garage=new RoadRouteService.Point(37.1,127.1);
        when(roads.pointForAddress("차고지")).thenReturn(garage);
        when(roads.distance(any())).thenReturn(ApiResponse.ok(new RoadRouteService.Distance(1000,List.of(1000L),List.of(600L))));
        var plan=planner.calculate(settings(false,"차고지",true,null,null),"출발","도착",false,route,at);
        assertEquals(garage,plan.handoverPoint()); assertEquals(garage,plan.returnPoint());
        assertEquals(at.plusMinutes(70),plan.minimumAt());
        assertThrows(BusinessException.class,() -> planner.calculate(settings(false,"",true,null,null),"출발","도착",false,route,at));
    }
}
