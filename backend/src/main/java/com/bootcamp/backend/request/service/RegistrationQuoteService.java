package com.bootcamp.backend.request.service;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import lombok.RequiredArgsConstructor;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.dto.ShipmentCreateRequest;
import com.bootcamp.backend.request.entity.*;
import com.bootcamp.backend.vehicle.entity.VehicleType;

/** Short-lived, process-local quotes. Neither distance nor price comes back from the browser. */
@Service
@RequiredArgsConstructor
public class RegistrationQuoteService {
    private final SavedRequestRouteService routes;
    private final Clock clock;
    private final Map<UUID, RouteSnapshot> routeCache = new HashMap<>();
    private final Map<UUID, Quote> quoteCache = new HashMap<>();
    private static final Duration TTL = Duration.ofMinutes(10);

    public record RoutePreview(long distanceMeters, List<Long> segmentMeters, UUID routeId, Instant expiresAt) {}
    public record Pricing(BigDecimal requiredTonnage, VehicleType requiredVehicleType,
            CargoTemperature cargoTemperature, boolean fragile, boolean urgent, int vehicleCount) {
        public Pricing {
            if (requiredTonnage == null || requiredTonnage.signum() <= 0 || vehicleCount < 1 || vehicleCount > 100)
                throw BusinessException.badRequest("톤수와 모집 차량 수를 확인해 주세요.");
            requiredTonnage = requiredTonnage.stripTrailingZeros();
        }
    }
    public record QuoteRequest(UUID routeId, Pricing pricing) {}
    public record QuotePreview(UUID quoteId, Instant expiresAt, BigDecimal distanceKm, FeeCalculator.Breakdown fee) {}
    private record RouteSnapshot(Long owner, Long sourceId, List<String> addresses, boolean roundTrip,
            RoadRouteService.AddressRoute route, Instant expiresAt) {}
    private record Quote(RouteSnapshot route, Pricing pricing, FeeCalculator.Breakdown fee, Instant expiresAt,
            boolean reserved) {}
    public record Confirmed(RoadRouteService.AddressRoute route, FeeCalculator.Breakdown fee) {}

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

    public synchronized QuotePreview quote(Long owner, QuoteRequest request) {
        requireOwner(owner);
        clean();
        if (request == null || request.pricing() == null) throw BusinessException.badRequest("견적 조건을 확인해 주세요.");
        var route = routeCache.get(request.routeId());
        if (route == null) throw expired();
        if (!route.owner().equals(owner)) throw BusinessException.forbidden("내 경로만 견적을 낼 수 있습니다.");
        if (quoteCache.size() >= 10000 || quoteCache.values().stream().filter(q -> q.route().owner().equals(owner)).count() >= 100)
            throw BusinessException.conflict("견적이 많아요. 잠시 후 다시 시도해 주세요.");
        var p = request.pricing();
        var fee = FeeCalculator.breakdown(route.route().km(), p.requiredTonnage(), p.requiredVehicleType(),
            p.cargoTemperature(), p.fragile(), route.roundTrip() ? TripType.ROUND_TRIP : TripType.ONE_WAY,
            route.addresses().size() - 2, p.urgent());
        var id = UUID.randomUUID();
        var quote = new Quote(route, p, fee, route.expiresAt(), false);
        quoteCache.put(id, quote);
        return new QuotePreview(id, quote.expiresAt(), route.route().km(), fee);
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
                || !q.pricing().equals(pricing))
            throw BusinessException.conflict("조건이 변경됐어요. 견적을 다시 조회하고 확인해 주세요.");
        quoteCache.put(request.getQuoteId(), new Quote(q.route(), q.pricing(), q.fee(), q.expiresAt(), true));
        return new Confirmed(q.route().route(), q.fee());
    }

    public synchronized void finish(UUID id, boolean success) {
        var q = quoteCache.get(id);
        if (q == null) return;
        if (success || !clock.instant().isBefore(q.expiresAt())) quoteCache.remove(id);
        else quoteCache.put(id, new Quote(q.route(), q.pricing(), q.fee(), q.expiresAt(), false));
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
