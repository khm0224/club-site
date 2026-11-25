package com.bootcamp.backend.request.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.dto.ShipmentCreateRequest;
import com.bootcamp.backend.request.entity.*;
import com.bootcamp.backend.vehicle.entity.VehicleType;

class RegistrationQuoteServiceTest {
    final SavedRequestRouteService routes = mock(SavedRequestRouteService.class);
    final Clock clock = mock(Clock.class);
    final RegistrationQuoteService service = new RegistrationQuoteService(routes, mock(RoadRouteService.class), clock);
    final Instant start = Instant.parse("2026-11-19T00:00:00Z");
    RegistrationQuoteService.QuotePreview quote;

    @BeforeEach void setup() {
        when(clock.instant()).thenReturn(start);
        when(routes.resolve(1L,null,List.of("출발","도착"),false)).thenReturn(
            new RoadRouteService.AddressRoute(new RoadRouteService.Distance(100000,List.of(100000L)),
                List.of(new RoadRouteService.Point(37.1,127.1),new RoadRouteService.Point(37.2,127.2))));
        var route = service.preview(1L,null,List.of("출발","도착"),false);
        quote = service.quote(1L,new RegistrationQuoteService.QuoteRequest(route.routeId(),
            new RegistrationQuoteService.Pricing(BigDecimal.ONE,VehicleType.CARGO,CargoTemperature.AMBIENT,false,false,1)));
    }
    ShipmentCreateRequest request() {
        var request = new ShipmentCreateRequest();
        ReflectionTestUtils.setField(request,"quoteId",quote.quoteId());
        ReflectionTestUtils.setField(request,"pickupAddress","출발");
        ReflectionTestUtils.setField(request,"deliveryAddress","도착");
        ReflectionTestUtils.setField(request,"requiredTonnage",new BigDecimal("1.0"));
        ReflectionTestUtils.setField(request,"requiredVehicleType",VehicleType.CARGO);
        ReflectionTestUtils.setField(request,"cargoTemperature",CargoTemperature.AMBIENT);
        ReflectionTestUtils.setField(request,"distanceKm",BigDecimal.ONE);
        return request;
    }
    @Test void serverDistanceAndFareAreFixedWithoutAnotherApiCall() {
        clearInvocations(routes);
        var confirmed = service.reserve(1L,request());
        assertEquals(new BigDecimal("100.0"),confirmed.route().km());
        assertEquals(220000,confirmed.fee().total());
        assertEquals(quote.fee(),confirmed.fee());
        verifyNoInteractions(routes);
    }
    @Test void changedConditionsOrAnotherOwnerCannotConfirm() {
        assertThrows(BusinessException.class,()->service.reserve(2L,request()));
        for (var field : Map.of("requiredTonnage",new BigDecimal("5"),"vehicleCount",2,
                "urgent",true,"deliveryAddress","새주소").entrySet()) {
            var request = request();
            ReflectionTestUtils.setField(request,field.getKey(),field.getValue());
            assertEquals(field.getValue(), ReflectionTestUtils.getField(request, field.getKey()));
            if (field.getKey().equals("vehicleCount")) assertEquals(2, request.getVehicleCount());
            assertThrows(BusinessException.class,()->service.reserve(1L,request),field.getKey());
        }
        assertNotNull(service.reserve(1L,request()));
    }
    @Test void expiredAndUnknownQuotesCannotBeUsed() {
        when(clock.instant()).thenReturn(start.plusSeconds(600));
        assertThrows(BusinessException.class,()->service.reserve(1L,request()));
        var unknown = request();
        ReflectionTestUtils.setField(unknown,"quoteId",UUID.randomUUID());
        assertThrows(BusinessException.class,()->service.reserve(1L,unknown));
    }
    @Test void reserveBlocksDuplicateAndRollbackAllowsRetry() {
        service.reserve(1L,request());
        assertThrows(BusinessException.class,()->service.reserve(1L,request()));
        service.finish(1L,quote.quoteId(),false);
        assertNotNull(service.reserve(1L,request()));
        service.finish(1L,quote.quoteId(),true);
        assertThrows(BusinessException.class,()->service.reserve(1L,request()));
    }

    // ===== REPORT 16 · 17 =====

    private RoadRouteService.AddressRoute route() {
        return new RoadRouteService.AddressRoute(new RoadRouteService.Distance(100000,List.of(100000L)),
            List.of(new RoadRouteService.Point(37.1,127.1),new RoadRouteService.Point(37.2,127.2)));
    }
    private RegistrationQuoteService.QuoteRequest quoteRequest(UUID routeId) {
        return new RegistrationQuoteService.QuoteRequest(routeId,
            new RegistrationQuoteService.Pricing(BigDecimal.ONE,VehicleType.CARGO,CargoTemperature.AMBIENT,false,false,1));
    }
    private static int status(BusinessException e) { return e.getStatus().value(); }

    @Test void kakaoCallLimitIsCheckedBeforeCallingKakaoAndIsPerUser() {
        // setup 에서 사용자 1 이 경로 1번 씀 (경유지 없는 견적은 카카오를 안 불러서 안 셈)
        for (int i = 1; i < RegistrationQuoteService.KAKAO_CALLS; i++) service.preview(1L,null,List.of("출발","도착"),false);
        clearInvocations(routes);
        var over = assertThrows(BusinessException.class,()->service.preview(1L,null,List.of("출발","도착"),false));
        assertEquals(429,status(over));
        assertEquals(RegistrationQuoteService.TOO_MANY_CALLS,over.getMessage());
        verifyNoInteractions(routes); // 한도를 넘은 요청은 카카오(경로 계산)를 부르지 않음
        // 다른 사용자는 영향 없음
        when(routes.resolve(2L,null,List.of("출발","도착"),false)).thenReturn(route());
        assertNotNull(service.preview(2L,null,List.of("출발","도착"),false).routeId());
        // 10분이 지나면 다시 쓸 수 있음
        when(clock.instant()).thenReturn(start.plus(RegistrationQuoteService.KAKAO_WINDOW).plusSeconds(1));
        assertNotNull(service.preview(1L,null,List.of("출발","도착"),false));
    }

    @Test void quotesWithoutKakaoAreNotThrottledButKakaoCallsInQuoteAreCheckedFirst() {
        for (int i = 1; i < RegistrationQuoteService.KAKAO_CALLS; i++) service.preview(1L,null,List.of("출발","도착"),false);
        // 한도를 다 써도, 카카오를 안 부르는 견적(입력할 때마다 다시 묻는 것)은 그대로 됨
        var routeId = ((Map<?, Map<UUID, ?>>) ReflectionTestUtils.getField(service,"routeCache")).get(1L).keySet().iterator().next();
        assertNotNull(service.quote(1L,quoteRequest(routeId)));

        // 경유지 일부만 도는 차량 = 카카오 호출 → 직전 확인에서 막히면 길찾기를 부르지 않음
        var roads = (RoadRouteService) ReflectionTestUtils.getField(service,"roads");
        var withStop = new RoadRouteService.AddressRoute(new RoadRouteService.Distance(100000,List.of(50000L,50000L)),
            List.of(new RoadRouteService.Point(37.1,127.1),new RoadRouteService.Point(37.15,127.15),new RoadRouteService.Point(37.2,127.2)));
        var skipStop = new CargoAllocation.CargoPlan(List.of(),PackagingType.PALLET,1,BigDecimal.ONE,BigDecimal.ONE,
            Collections.singletonList((StopType) null));
        var pricing = new RegistrationQuoteService.Pricing(BigDecimal.ONE,VehicleType.CARGO,CargoTemperature.AMBIENT,false,false,1);
        Runnable limit = () -> { throw new BusinessException(org.springframework.http.HttpStatus.TOO_MANY_REQUESTS,"limit"); };
        var over = assertThrows(BusinessException.class,()->ReflectionTestUtils.invokeMethod(service,"planVehicles",
            withStop,false,List.of(skipStop),pricing,limit));
        assertEquals(429,status(over));
        verifyNoInteractions(roads);
    }

    @SuppressWarnings("unchecked")
    @Test void fullCacheOfOneUserDoesNotBlockOthersAndIsCheckedBeforeKakao() {
        when(routes.resolve(2L,null,List.of("출발","도착"),false)).thenReturn(route());
        // 사용자 1 의 경로 보관함을 한도까지 채움 (복사본으로)
        var cache = (Map<Long, Map<UUID, Object>>) ReflectionTestUtils.getField(service,"routeCache");
        var mine = cache.get(1L);
        var one = mine.values().iterator().next();
        while (mine.size() < RegistrationQuoteService.PER_USER_CACHE) mine.put(UUID.randomUUID(),one);
        clearInvocations(routes);
        var full = assertThrows(BusinessException.class,()->service.preview(1L,null,List.of("출발","도착"),false));
        assertEquals(409,status(full));
        verifyNoInteractions(routes);
        // 다른 사용자는 각자 보관함이라 그대로 조회 · 견적 가능
        var other = service.preview(2L,null,List.of("출발","도착"),false);
        assertNotNull(service.quote(2L,quoteRequest(other.routeId())));
    }

    @Test void anotherUsersRouteOrQuoteCannotBeUsed() {
        when(routes.resolve(2L,null,List.of("출발","도착"),false)).thenReturn(route());
        var mineRoute = service.preview(1L,null,List.of("출발","도착"),false);
        assertThrows(BusinessException.class,()->service.quote(2L,quoteRequest(mineRoute.routeId())));
        assertThrows(BusinessException.class,()->service.schedule(2L,new RegistrationQuoteService.ScheduleRequest(
            mineRoute.routeId(),quote.quoteId(),java.time.LocalDateTime.of(2026,11,20,9,0),List.of(),null)));
    }
}
