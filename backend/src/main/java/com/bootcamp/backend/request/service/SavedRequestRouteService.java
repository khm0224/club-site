package com.bootcamp.backend.request.service;

import java.util.*;
import java.math.BigDecimal;
import org.springframework.stereotype.Service;
import lombok.RequiredArgsConstructor;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.repository.*;

@Service
@RequiredArgsConstructor
public class SavedRequestRouteService {
    private final ShipmentRepository shipments;
    private final ShipmentStopRepository stops;
    private final RoadRouteService roads;

    /** Saved coordinates come only from the owner's DB record, never the browser. */
    public RoadRouteService.AddressRoute resolve(Long userId, Long sourceId, List<String> addresses, boolean roundTrip) {
        if (sourceId == null) return roads.fromAddresses(addresses, roundTrip);
        if (userId == null) throw BusinessException.forbidden("로그인이 필요합니다.");
        var source = shipments.findById(sourceId).orElseThrow(() -> BusinessException.notFound("원본 요청을 찾을 수 없습니다."));
        if (!source.isOwnedBy(userId)) throw BusinessException.forbidden("내 요청만 다시 요청할 수 있습니다.");
        if (addresses == null || addresses.size() < 2 || addresses.size() > 3
            || addresses.stream().anyMatch(a -> a == null || a.isBlank() || a.length() > 255))
            throw BusinessException.badRequest("운송 주소를 확인해 주세요.");
        var known = new HashMap<String, RoadRouteService.Point>();
        put(known, source.getPickupAddress(), source.getPickupLat(), source.getPickupLng());
        put(known, source.getDeliveryAddress(), source.getDeliveryLat(), source.getDeliveryLng());
        for (var stop : stops.findByShipment_ShipmentIdOrderBySeqAsc(sourceId))
            put(known, stop.getAddress(), stop.getLat(), stop.getLng());
        var points = new ArrayList<RoadRouteService.Point>();
        for (String address : addresses) {
            var point = known.get(address.trim());
            points.add(point == null ? roads.pointForAddress(address) : point);
        }
        var route = new ArrayList<>(points);
        if (roundTrip) route.add(points.getFirst());
        return new RoadRouteService.AddressRoute(
            roads.distance(new RoadRouteService.RouteRequest(route, roundTrip)).getData(), List.copyOf(points));
    }
    private static void put(Map<String,RoadRouteService.Point> map, String address, BigDecimal lat, BigDecimal lng) {
        if (address != null && lat != null && lng != null)
            map.put(address.trim(), new RoadRouteService.Point(lat.doubleValue(),lng.doubleValue()));
    }
}
