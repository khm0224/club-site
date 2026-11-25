package com.bootcamp.backend.request.service;

import static org.junit.jupiter.api.Assertions.*;
import java.time.LocalDateTime;
import java.util.*;
import org.junit.jupiter.api.Test;

class ScheduleTimingTest {
    final LocalDateTime pickup=LocalDateTime.of(2030,1,1,9,0);
    final RoadRouteService.AddressRoute route=new RoadRouteService.AddressRoute(
        new RoadRouteService.Distance(150000,List.of(50000L,100000L,50000L),List.of(3600L,7200L,3600L)),
        List.of(new RoadRouteService.Point(37,127),new RoadRouteService.Point(37.2,127),new RoadRouteService.Point(37.4,127)));
    @Test void emptyFieldsUseTravelPlusOneHourAtEveryPointAndExcludeTheReturnLeg() {
        var times=ScheduleTiming.calculate(pickup,Collections.singletonList(null),null,route,List.of());
        assertEquals(pickup.plusHours(2),times.stops().getFirst().value());
        assertEquals(pickup.plusHours(5),times.delivery().value());
    }
    @Test void laterManualWaypointMovesDeliveryMinimumAndTooEarlyInputCannotMoveItEarlier() {
        var later=ScheduleTiming.calculate(pickup,List.of(pickup.plusHours(4)),null,route,List.of());
        assertEquals(pickup.plusHours(7),later.delivery().minimumAt());
        var early=ScheduleTiming.calculate(pickup,List.of(pickup.plusMinutes(30)),pickup.plusHours(3),route,List.of());
        assertEquals(pickup.plusHours(2),early.stops().getFirst().value());
        assertEquals(pickup.plusHours(5),early.delivery().minimumAt());
    }
    @Test void clearingManualWaypointRestoresAutomaticTime() {
        var auto=ScheduleTiming.calculate(pickup,Collections.singletonList(null),null,route,List.of());
        var manual=ScheduleTiming.calculate(pickup,List.of(pickup.plusHours(4)),null,route,List.of());
        assertNotEquals(auto.delivery().value(),manual.delivery().value());
        assertEquals(pickup.plusHours(5),auto.delivery().value());
    }
}
