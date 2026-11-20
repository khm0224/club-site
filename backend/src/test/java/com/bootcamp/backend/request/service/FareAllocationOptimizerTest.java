package com.bootcamp.backend.request.service;

import static org.junit.jupiter.api.Assertions.*;
import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;
import com.bootcamp.backend.request.entity.*;
import com.bootcamp.backend.request.service.CargoAllocation.*;

class FareAllocationOptimizerTest {
    Input input(boolean roundTrip) {
        return new Input(roundTrip ? TripType.ROUND_TRIP : TripType.ONE_WAY,1,2,BigDecimal.ONE,
            null,PackagingType.BOX,null,null,List.of());
    }
    CargoRow row(String name, int from, int to, int quantity, String weight) {
        return new CargoRow(name,from,to,quantity,new BigDecimal(weight));
    }
    CargoPlan plan(boolean roundTrip, CargoRow... rows) {
        return CargoAllocation.validatedPlan(input(roundTrip),List.of(rows),PackagingType.BOX);
    }
    long cost(List<CargoPlan> plans) {
        return plans.stream().mapToLong(p -> p.stopTypes().getFirst() == null ? 220000 : 360000).sum();
    }
    @Test void removesUnnecessaryWaypointAndMatchesKnownMinimum() {
        var baseline=List.of(plan(false,row("B",0,1,3,"300"),row("C",0,2,3,"300")),
            plan(false,row("B",0,1,3,"300"),row("C",0,2,3,"300")));
        var result=FareAllocationOptimizer.optimize(baseline,BigDecimal.ONE,false,this::cost);
        assertEquals(720000,cost(baseline));
        assertEquals(580000,cost(result)); // B must be visited by at least one vehicle.
        assertConserved(baseline,result);
        assertTrue(result.stream().allMatch(p -> p.quantity()>0 && p.maxOnboardKg().compareTo(new BigDecimal("1000"))<=0));
    }
    @Test void capacityPreventsPuttingAllWaypointCargoOnOneTruck() {
        var baseline=List.of(plan(false,row("B",0,1,6,"600"),row("C",0,2,3,"300")),
            plan(false,row("B",0,1,6,"600"),row("C",0,2,3,"300")));
        var result=FareAllocationOptimizer.optimize(baseline,BigDecimal.ONE,false,this::cost);
        assertEquals(720000,cost(result));
        assertConserved(baseline,result);
    }
    @Test void roundTripChecksSegmentLoadInsteadOfSumOfOutgoingAndReturn() {
        var baseline=List.of(plan(true,row("B",0,1,3,"300"),row("C",0,2,3,"300"),row("return",2,3,2,"400")),
            plan(true,row("B",0,1,3,"300"),row("C",0,2,3,"300"),row("return",2,3,2,"400")));
        var result=FareAllocationOptimizer.optimize(baseline,BigDecimal.ONE,true,this::cost);
        assertEquals(580000,cost(result));
        assertConserved(baseline,result);
        assertTrue(result.stream().allMatch(p -> p.maxOnboardKg().compareTo(new BigDecimal("1000"))<=0));
    }
    @Test void retainsBaselineWhenNoCandidateIsCheaper() {
        var baseline=List.of(plan(false,row("C",0,2,2,"0.03")),plan(false,row("C",0,2,2,"0.03")));
        var result=FareAllocationOptimizer.optimize(baseline,BigDecimal.ONE,false,p -> 10);
        assertSame(baseline,result);
    }
    @Test void boundsSearchWorkAndKeepsOriginalWhenPricesTie() {
        var truck=plan(false,row("C1",0,2,1,"10"),row("C2",0,2,1,"10"),
            row("C3",0,2,1,"10"),row("C4",0,2,1,"10"));
        var baseline=List.of(truck,truck,truck);
        var calls=new java.util.concurrent.atomic.AtomicInteger();
        var result=FareAllocationOptimizer.optimize(baseline,BigDecimal.ONE,false,p -> {
            calls.incrementAndGet();
            return 100;
        });
        assertSame(baseline,result);
        assertTrue(calls.get()<=2001);
    }
    void assertConserved(List<CargoPlan> before,List<CargoPlan> after) {
        assertEquals(totals(before),totals(after));
    }
    Map<String,String> totals(List<CargoPlan> plans) {
        Map<String,Integer> quantities=new TreeMap<>();
        Map<String,BigDecimal> weights=new TreeMap<>();
        plans.forEach(p -> p.rows().forEach(r -> {
            String key=r.name()+":"+r.pickupSeq()+":"+r.deliverySeq();
            quantities.merge(key,r.quantity(),Integer::sum);
            weights.merge(key,r.weightKg(),BigDecimal::add);
        }));
        Map<String,String> result=new TreeMap<>();
        quantities.forEach((k,v) -> result.put(k,v+":"+weights.get(k).stripTrailingZeros().toPlainString()));
        return result;
    }
}
