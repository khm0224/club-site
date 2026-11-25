package com.bootcamp.backend.request.service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.ObjectMapper;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.ApiResponse;

/** 자동차 추천 경로의 예상 도로 거리. 요율과 DB 구조는 변경하지 않습니다. */
@org.springframework.stereotype.Service
public class RoadRouteService {
    private final String key;
    private final ObjectMapper mapper;
    private final HttpClient client;
    @org.springframework.beans.factory.annotation.Autowired
    public RoadRouteService(@Value("${KAKAO_REST_API_KEY:}") String key, ObjectMapper mapper) {
        this(key, mapper, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
    }
    public RoadRouteService(String key, ObjectMapper mapper, HttpClient client) {
        this.key = key;
        this.mapper = mapper;
        this.client = client;
    }
    public record Point(double lat, double lng) {}
    public record RouteRequest(List<Point> points, boolean roundTrip) {}
    public record Distance(long distanceMeters, List<Long> segmentMeters, List<Long> segmentSeconds) {
        public Distance(long meters, List<Long> segments) { this(meters,segments,List.of()); }
    }

    public ApiResponse<Distance> distance(RouteRequest body) {
        var points = body.points();
        int max = body.roundTrip() ? 4 : 3;
        if (points == null || points.size() < (body.roundTrip() ? 3 : 2) || points.size() > max
            || points.stream().anyMatch(p -> p == null || !Double.isFinite(p.lat()) || !Double.isFinite(p.lng())
                || p.lat() < 33 || p.lat() > 39.5 || p.lng() < 124 || p.lng() > 132)) {
            throw BusinessException.badRequest("상차지·경유지·목적지 좌표를 확인해 주세요.");
        }
        if (body.roundTrip() && !points.getFirst().equals(points.getLast()))
            throw BusinessException.badRequest("복귀지는 처음 상차지여야 합니다.");
        if (key.isBlank()) throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE,
            "백엔드에 KAKAO_REST_API_KEY를 설정하고 서버를 재시작해 주세요.");
        var distances = new ArrayList<Long>();
        var seconds = new ArrayList<Long>();
        int end = body.roundTrip() ? points.size() - 1 : points.size();
        var outbound=find(points.subList(0,end));
        distances.addAll(outbound.segmentMeters()); seconds.addAll(outbound.segmentSeconds());
        if (body.roundTrip()) {
            var back=find(List.of(points.get(end-1),points.getFirst()));
            distances.addAll(back.segmentMeters()); seconds.addAll(back.segmentSeconds());
        }
        return ApiResponse.ok(new Distance(distances.stream().mapToLong(Long::longValue).sum(), distances,seconds));
    }
    public record AddressRoute(Distance distance, List<Point> points) {
        public java.math.BigDecimal km() {
            return java.math.BigDecimal.valueOf(distance.distanceMeters()).divide(
                java.math.BigDecimal.valueOf(1000), 1, java.math.RoundingMode.HALF_UP);
        }
    }
    public AddressRoute fromAddresses(List<String> addresses, boolean roundTrip) {
        if (addresses == null || addresses.size() < 2 || addresses.size() > 3
            || addresses.stream().anyMatch(a -> a == null || a.isBlank() || a.length() > 255))
            throw BusinessException.badRequest("상차지·경유지·목적지 주소를 확인해 주세요.");
        var points = new ArrayList<Point>();
        for (String address : addresses) points.add(geocode(address));
        var route = new ArrayList<>(points);
        if (roundTrip) route.add(points.getFirst());
        return new AddressRoute(distance(new RouteRequest(route, roundTrip)).getData(), List.copyOf(points));
    }
    public Point pointForAddress(String address) { return geocode(address); }
    private Point geocode(String address) {
        if (key.isBlank()) throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "카카오 REST API 키 설정을 확인해 주세요.");
        try {
            var url = "https://dapi.kakao.com/v2/local/search/address.json?analyze_type=exact&query="
                + URLEncoder.encode(address.trim(), StandardCharsets.UTF_8);
            var request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(10))
                .header("Authorization", "KakaoAK " + key.trim()).GET().build();
            var response = client.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) throw new IllegalStateException();
            var docs = mapper.readTree(response.body()).path("documents");
            if (docs.size() != 1) throw BusinessException.badRequest("주소를 정확한 기본 주소로 선택해 주세요.");
            var doc = docs.path(0);
            return new Point(Double.parseDouble(doc.path("y").asText()), Double.parseDouble(doc.path("x").asText()));
        } catch (BusinessException e) { throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new BusinessException(HttpStatus.BAD_GATEWAY, "주소 확인이 중단됐어요.");
        } catch (Exception e) {
            throw new BusinessException(HttpStatus.BAD_GATEWAY, "서버에서 주소를 확인하지 못했어요. 다시 시도해 주세요.");
        }
    }
    private String coordinate(Point p) { return p.lng() + "," + p.lat(); }
    private Distance find(List<Point> points) {
        String url = "https://apis-navi.kakaomobility.com/v1/directions?priority=RECOMMEND&summary=false&alternatives=false"
            + "&origin=" + coordinate(points.getFirst()) + "&destination=" + coordinate(points.getLast());
        if (points.size() > 2) url += "&waypoints=" + URLEncoder.encode(coordinate(points.get(1)), StandardCharsets.UTF_8);
        try {
            var request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(12))
                .header("Authorization", "KakaoAK " + key.trim()).GET().build();
            var response = client.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) throw new BusinessException(HttpStatus.BAD_GATEWAY,
                response.statusCode() == 429 ? "길찾기 호출 한도를 초과했어요." : "길찾기 API 키와 사용 권한을 확인해 주세요.");
            var route = mapper.readTree(response.body()).path("routes").path(0);
            if (route.path("result_code").asInt(-1) != 0)
                throw BusinessException.badRequest("선택한 주소를 연결하는 자동차 경로를 찾지 못했어요.");
            var segments = new ArrayList<Long>();
            var seconds = new ArrayList<Long>();
            for (var section : route.path("sections")) {
                long meters = section.path("distance").asLong(-1);
                if (meters < 0) throw new IllegalStateException();
                long duration = section.path("duration").asLong(-1);
                if(duration < 0) throw new IllegalStateException();
                segments.add(meters);
                seconds.add(duration);
            }
            if (segments.size() != points.size() - 1) throw new IllegalStateException();
            return new Distance(segments.stream().mapToLong(Long::longValue).sum(),segments,seconds);
        } catch (BusinessException e) { throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new BusinessException(HttpStatus.BAD_GATEWAY, "도로 거리 조회가 중단됐어요.");
        } catch (Exception e) {
            throw new BusinessException(HttpStatus.BAD_GATEWAY, "도로 거리를 조회하지 못했어요. 다시 시도해 주세요.");
        }
    }
}
