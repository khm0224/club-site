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
        service.finish(quote.quoteId(),false);
        assertNotNull(service.reserve(1L,request()));
        service.finish(quote.quoteId(),true);
        assertThrows(BusinessException.class,()->service.reserve(1L,request()));
    }
}
