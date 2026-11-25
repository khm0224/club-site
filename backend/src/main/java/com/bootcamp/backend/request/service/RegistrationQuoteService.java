package com.bootcamp.backend.request.service;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import lombok.RequiredArgsConstructor;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.dto.ShipmentCreateRequest;
import com.bootcamp.backend.request.dto.ShipmentCargoItemRequest;
import com.bootcamp.backend.request.service.CargoAllocation.CargoPlan;
import com.bootcamp.backend.request.entity.*;
import com.bootcamp.backend.vehicle.entity.VehicleType;

/** Short-lived, process-local quotes. Neither distance nor price comes back from the browser. */
@Service
@RequiredArgsConstructor
public class RegistrationQuoteService {
    private final SavedRequestRouteService routes;
    private final RoadRouteService roads;
    private final Clock clock;
    private final Map<UUID, RouteSnapshot> routeCache = new HashMap<>();
    private final Map<UUID, Quote> quoteCache = new HashMap<>();
    private static final Duration TTL = Duration.ofMinutes(10);

    public record RoutePreview(long distanceMeters, List<Long> segmentMeters, UUID routeId, Instant expiresAt) {}
    public record ScheduleRequest(@jakarta.validation.constraints.NotNull UUID routeId,UUID quoteId,
        @jakarta.validation.constraints.NotNull LocalDateTime pickupAt,
        @jakarta.validation.constraints.NotNull @jakarta.validation.constraints.Size(max=1) List<LocalDateTime> stopTimes,
        LocalDateTime deliveryAt) {}
    public ScheduleTiming.Preview schedule(Long owner,ScheduleRequest request) {
        requireOwner(owner);
        RouteSnapshot route; List<VehiclePlan> vehicles=List.of();
        synchronized(this) {
            clean(); route=routeCache.get(request.routeId());
            if(route==null) throw expired();
            if(!route.owner().equals(owner)) throw BusinessException.forbidden("내 경로만 조회할 수 있습니다.");
            if(request.quoteId()!=null) {
                var quote=quoteCache.get(request.quoteId());
                if(quote==null) throw expired();
                if(!quote.route().owner().equals(owner)) throw BusinessException.forbidden("내 견적만 조회할 수 있습니다.");
                if(!quote.route().equals(route)) throw BusinessException.conflict("경로가 변경됐어요. 견적을 다시 조회해 주세요.");
                vehicles=quote.vehicles();
            }
        }
        return ScheduleTiming.calculate(request.pickupAt(),request.stopTimes(),request.deliveryAt(),route.route(),vehicles);
    }
    public record ReturnContext(String pickupAddress,String deliveryAddress,boolean roundTrip,
        RoadRouteService.AddressRoute route,LocalDateTime deliveryAt) {}
    public ReturnContext returnContext(Long owner,UUID quoteId,int vehicleNumber,LocalDateTime pickupAt,
            List<LocalDateTime> stopTimes,LocalDateTime deliveryAt) {
        requireOwner(owner);
        Quote quote;
        synchronized(this) {
            clean(); quote=quoteCache.get(quoteId);
            if(quote==null) throw expired();
            if(!quote.route().owner().equals(owner)) throw BusinessException.forbidden("내 견적만 조회할 수 있습니다.");
        }
        if(vehicleNumber<1 || vehicleNumber>quote.vehicles().size()) throw BusinessException.badRequest("운송 계획을 선택해 주세요.");
        var timing=ScheduleTiming.calculate(pickupAt,stopTimes,deliveryAt,quote.route().route(),quote.vehicles());
        var plan=quote.vehicles().get(vehicleNumber-1);
        var effectiveStops=timing.stops().stream().map(ScheduleTiming.Time::value).toList();
        var auto=DeliveryTimeEstimator.estimateRoute(pickupAt,plan.stopIndexes().stream().map(effectiveStops::get).toList(),plan.route(),0);
        var at=deliveryAt==null || deliveryAt.isBefore(auto) ? auto : deliveryAt;
        return new ReturnContext(quote.route().addresses().getFirst(),quote.route().addresses().getLast(),quote.route().roundTrip(),plan.route(),at);
    }
    public record Pricing(BigDecimal requiredTonnage, VehicleType requiredVehicleType,
            CargoTemperature cargoTemperature, boolean fragile, boolean urgent, int vehicleCount) {
        public Pricing {
            com.bootcamp.backend.vehicle.service.VehicleRequirements.validate(cargoTemperature, requiredVehicleType);
            if (requiredTonnage == null || requiredTonnage.signum() <= 0 || vehicleCount < 1 || vehicleCount > 100)
                throw BusinessException.badRequest("톤수와 모집 차량 수를 확인해 주세요.");
            requiredTonnage = requiredTonnage.stripTrailingZeros();
        }
    }
    public record QuoteRequest(UUID routeId, Pricing pricing,
            List<@jakarta.validation.constraints.NotNull @jakarta.validation.Valid ShipmentCargoItemRequest> cargoItems) {
        public QuoteRequest(UUID id, Pricing pricing) { this(id, pricing, List.of()); }
    }
    public record VehiclePreview(int vehicleNumber, List<String> addresses, List<Integer> stopIndexes, BigDecimal distanceKm,
            FeeCalculator.Breakdown fee, Integer quantity, BigDecimal weightKg, BigDecimal maxOnboardKg) {}
    public record QuotePreview(UUID quoteId, Instant expiresAt, BigDecimal distanceKm,
            FeeCalculator.Breakdown fee, List<VehiclePreview> vehicles) {}
    private record RouteSnapshot(Long owner, Long sourceId, List<String> addresses, boolean roundTrip,
            RoadRouteService.AddressRoute route, Instant expiresAt) {}
    private record Quote(RouteSnapshot route, Pricing pricing, List<CargoSignature> cargoKey, List<VehiclePlan> vehicles,
            FeeCalculator.Breakdown fee, Instant expiresAt,
            boolean reserved) {}
    public record VehiclePlan(RoadRouteService.AddressRoute route, List<Integer> stopIndexes,
            FeeCalculator.Breakdown fee, CargoPlan allocation) {}
    public record Confirmed(RoadRouteService.AddressRoute route, FeeCalculator.Breakdown fee, List<VehiclePlan> vehicles) {}

    public RoutePreview preview(Long owner, Long sourceId, List<String> addresses, boolean roundTrip) {
        requireOwner(owner);
        var resolved = routes.resolve(owner, sourceId, addresses, roundTrip);
        var id = UUID.randomUUID();
        var expires = clock.instant().plus(TTL);
        synchronized (this) {
            clean();
            if (routeCache.size() >= 10000 || routeCache.values().stream().filter(r -> r.owner().equals(owner)).count() >= 100)
                throw BusinessException.conflict("조회가 많아요. 잠시 후 다시 시도해 주세요.");
            routeCache.put(id, new RouteSnapshot(owner, sourceId, normalized(addresses), roundTrip, resolved, expires));
        }
        return new RoutePreview(resolved.distance().distanceMeters(), resolved.distance().segmentMeters(), id, expires);
    }

    public QuotePreview quote(Long owner, QuoteRequest request) {
        requireOwner(owner);
        if (request == null || request.pricing() == null) throw BusinessException.badRequest("견적 조건을 확인해 주세요.");
        RouteSnapshot route;
        synchronized (this) {
            clean();
            route = routeCache.get(request.routeId());
            if (route == null) throw expired();
            if (!route.owner().equals(owner)) throw BusinessException.forbidden("내 경로만 견적을 낼 수 있습니다.");
        }
        var p = request.pricing();
        var items = request.cargoItems() == null ? List.<ShipmentCargoItemRequest>of() : request.cargoItems();
        List<CargoPlan> allocations;
        if (items.isEmpty()) {
            if (p.vehicleCount() > 1) throw BusinessException.badRequest("여러 대 견적은 화물별 상하차 계획을 입력해 주세요.");
            allocations = Collections.singletonList(null); // Compatibility for single-vehicle quote clients.
        } else {
            allocations = CargoAllocation.allocate(new CargoAllocation.Input(
                route.roundTrip() ? TripType.ROUND_TRIP : TripType.ONE_WAY, route.addresses().size()-2,
                p.vehicleCount(), p.requiredTonnage(), null, null, null, null, items));
        }
        // Slow directions calls happen outside both the cache lock and any DB transaction.
        var vehicles = planVehicles(route.route(), route.roundTrip(), allocations, p);
        var fee = sumFees(vehicles);
        var id = UUID.randomUUID();
        var quote = new Quote(route, p, items.isEmpty() ? null : cargoKey(items), vehicles, fee, route.expiresAt(), false);
        synchronized (this) {
            clean();
            if (!clock.instant().isBefore(route.expiresAt())) throw expired();
            if (quoteCache.size() >= 10000 || quoteCache.values().stream().filter(q -> q.route().owner().equals(owner)).count() >= 100)
                throw BusinessException.conflict("견적이 많아요. 잠시 후 다시 시도해 주세요.");
            quoteCache.put(id, quote);
        }
        var previews = new ArrayList<VehiclePreview>();
        for (int i=0; i<vehicles.size(); i++) {
            var v = vehicles.get(i);
            var addresses = new ArrayList<String>();
            addresses.add(route.addresses().getFirst());
            v.stopIndexes().forEach(index -> addresses.add(route.addresses().get(index+1)));
            addresses.add(route.addresses().getLast());
            if (route.roundTrip()) addresses.add(route.addresses().getFirst());
            var a = v.allocation();
            previews.add(new VehiclePreview(i+1, List.copyOf(addresses),v.stopIndexes(), v.route().km(),v.fee(),
                a == null ? null : a.quantity(), a == null ? null : a.weightKg(), a == null ? null : a.maxOnboardKg()));
        }
        return new QuotePreview(id, quote.expiresAt(), route.route().km(), fee, List.copyOf(previews));
    }

    public synchronized Confirmed reserve(Long owner, ShipmentCreateRequest request) {
        clean();
        var q = quoteCache.get(request.getQuoteId());
        if (q == null) throw expired();
        if (!q.route().owner().equals(owner)) throw BusinessException.forbidden("내 견적만 등록할 수 있습니다.");
        if (q.reserved()) throw BusinessException.conflict("이미 등록 처리 중인 견적입니다.");
        var addresses = new ArrayList<String>();
        addresses.add(request.getPickupAddress());
        request.getStops().forEach(s -> addresses.add(s.address()));
        addresses.add(request.getDeliveryAddress());
        var pricing = new Pricing(request.getRequiredTonnage(), request.getRequiredVehicleType(),
            request.getCargoTemperature(), request.isFragile(), request.isUrgent(), request.getVehicleCount());
        if (!q.route().addresses().equals(normalized(addresses))
                || !Objects.equals(q.route().sourceId(), request.getSourceShipmentId())
                || q.route().roundTrip() != (request.getTripType() == TripType.ROUND_TRIP)
                || !q.pricing().equals(pricing)
                || (q.cargoKey() != null && !q.cargoKey().equals(cargoKey(request.getCargoItems()))))
            throw BusinessException.conflict("조건이 변경됐어요. 견적을 다시 조회하고 확인해 주세요.");
        quoteCache.put(request.getQuoteId(), new Quote(q.route(), q.pricing(), q.cargoKey(), q.vehicles(), q.fee(), q.expiresAt(), true));
        return new Confirmed(q.route().route(), q.fee(), q.vehicles());
    }

    public synchronized void finish(UUID id, boolean success) {
        var q = quoteCache.get(id);
        if (q == null) return;
        if (success || !clock.instant().isBefore(q.expiresAt())) quoteCache.remove(id);
        else quoteCache.put(id, new Quote(q.route(), q.pricing(), q.cargoKey(), q.vehicles(), q.fee(), q.expiresAt(), false));
    }

    public List<VehiclePlan> planVehicles(RoadRouteService.AddressRoute original, boolean roundTrip,
            List<CargoPlan> allocations, Pricing p) {
        var routeByStops = new HashMap<List<Integer>, RoadRouteService.AddressRoute>();
        int stopCount = original.points().size()-2;
        var allStops = java.util.stream.IntStream.range(0,stopCount).boxed().toList();
        routeByStops.put(allStops, original);
        // One request-scoped route cache is shared by every candidate. Current UI supports one waypoint.
        var optimized = stopCount <= 1 ? FareAllocationOptimizer.optimize(allocations, p.requiredTonnage(), roundTrip,
            candidate -> planVehicleRoutes(original, roundTrip, candidate, p, routeByStops).stream()
                .mapToLong(v -> v.fee().total()).sum()) : allocations;
        return planVehicleRoutes(original, roundTrip, optimized, p, routeByStops);
    }

    private List<VehiclePlan> planVehicleRoutes(RoadRouteService.AddressRoute original, boolean roundTrip,
            List<CargoPlan> allocations, Pricing p, Map<List<Integer>, RoadRouteService.AddressRoute> routeByStops) {
        var results = new ArrayList<VehiclePlan>();
        int stopCount = original.points().size()-2;
        for (CargoPlan allocation : allocations) {
            var selected = new ArrayList<Integer>();
            for (int i=0;i<stopCount;i++)
                if (allocation == null || allocation.stopTypes().get(i) != null) selected.add(i);
            var key = List.copyOf(selected);
            var route = routeByStops.get(key);
            if (route == null) {
                var points = new ArrayList<RoadRouteService.Point>();
                points.add(original.points().getFirst());
                selected.forEach(i -> points.add(original.points().get(i+1)));
                points.add(original.points().getLast());
                var itinerary = new ArrayList<>(points);
                if (roundTrip) itinerary.add(points.getFirst());
                route = new RoadRouteService.AddressRoute(roads.distance(
                    new RoadRouteService.RouteRequest(itinerary,roundTrip)).getData(),List.copyOf(points));
                routeByStops.put(key,route);
            }
            var fee = FeeCalculator.breakdown(route.km(),p.requiredTonnage(),p.requiredVehicleType(),p.cargoTemperature(),
                p.fragile(),roundTrip ? TripType.ROUND_TRIP : TripType.ONE_WAY,selected.size(),p.urgent());
            results.add(new VehiclePlan(route,key,fee,allocation));
        }
        return List.copyOf(results);
    }

    private static FeeCalculator.Breakdown sumFees(List<VehiclePlan> vehicles) {
        int base=0,distance=0,ton=0,vehicle=0,cargo=0,total=0,stop=0,urgent=0,discount=0;
        for (var v: vehicles) {
            var f=v.fee(); base+=f.baseFee(); distance+=f.distanceFee(); ton+=f.tonnageFee(); vehicle+=f.vehicleFee();
            cargo+=f.cargoFee(); total+=f.total(); stop+=f.stopFee(); urgent+=f.urgentFee(); discount+=f.roundTripDiscount();
        }
        return new FeeCalculator.Breakdown(base,distance,ton,vehicle,cargo,total,stop,urgent,discount);
    }

    private record CargoSignature(String name, PackagingType unit, int quantity, BigDecimal weight,
            int pickup, List<ShipmentCargoItemRequest.UnloadRequest> unloads) {}
    private static List<CargoSignature> cargoKey(List<ShipmentCargoItemRequest> items) {
        return items.stream().map(i -> new CargoSignature(i.name().trim(),i.quantityUnit(),i.quantity(),
            i.weightKg().stripTrailingZeros(),i.pickupSeq(),i.unloads().stream()
                .sorted(Comparator.comparingInt(ShipmentCargoItemRequest.UnloadRequest::stopSeq)).toList())).toList();
    }
    private void clean() {
        var now = clock.instant();
        routeCache.values().removeIf(r -> !now.isBefore(r.expiresAt()));
        quoteCache.values().removeIf(q -> !q.reserved() && !now.isBefore(q.expiresAt()));
    }
    private static List<String> normalized(List<String> addresses) {
        if (addresses == null || addresses.stream().anyMatch(Objects::isNull))
            throw BusinessException.badRequest("운송 주소를 확인해 주세요.");
        return addresses.stream().map(String::trim).toList();
    }
    private static void requireOwner(Long owner) {
        if (owner == null) throw BusinessException.forbidden("로그인이 필요합니다.");
    }
    private static BusinessException expired() {
        return BusinessException.conflict("견적이 만료됐거나 서버가 재시작됐어요. 견적을 다시 조회하고 확인해 주세요.");
    }
}
