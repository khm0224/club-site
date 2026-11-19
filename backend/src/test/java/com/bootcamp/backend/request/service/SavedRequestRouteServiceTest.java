package com.bootcamp.backend.request.service;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import org.junit.jupiter.api.Test;
import java.util.*;
import java.math.BigDecimal;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.repository.*;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.exception.BusinessException;

class SavedRequestRouteServiceTest {
    ShipmentRepository shipments = mock(ShipmentRepository.class);
    ShipmentStopRepository stops = mock(ShipmentStopRepository.class);
    RoadRouteService roads = mock(RoadRouteService.class);
    SavedRequestRouteService service = new SavedRequestRouteService(shipments,stops,roads,new RegistrationTransactions());
    Shipment source = mock(Shipment.class);
    void setup() {
        when(shipments.findById(31L)).thenReturn(Optional.of(source));
        when(source.isOwnedBy(1L)).thenReturn(true);
        when(source.getPickupAddress()).thenReturn("출발");
        when(source.getDeliveryAddress()).thenReturn("도착");
        when(source.getPickupLat()).thenReturn(new BigDecimal("37.1"));
        when(source.getPickupLng()).thenReturn(new BigDecimal("127.1"));
        when(source.getDeliveryLat()).thenReturn(new BigDecimal("37.2"));
        when(source.getDeliveryLng()).thenReturn(new BigDecimal("127.2"));
        when(stops.findByShipment_ShipmentIdOrderBySeqAsc(31L)).thenReturn(List.of());
        when(roads.distance(any())).thenReturn(ApiResponse.ok(new RoadRouteService.Distance(123000,List.of(123000L))));
    }
    @Test void reuseOwnSavedCoordinatesWithoutGeocodingAndAppendReturn() {
        setup();
        var result = service.resolve(1L,31L,List.of("출발","도착"),true);
        assertEquals(new BigDecimal("123.0"),result.km());
        var request = org.mockito.ArgumentCaptor.forClass(RoadRouteService.RouteRequest.class);
        verify(roads).distance(request.capture());
        assertEquals(3,request.getValue().points().size());
        assertEquals(request.getValue().points().getFirst(),request.getValue().points().getLast());
        verify(roads,never()).pointForAddress(anyString());
        verify(roads,never()).fromAddresses(anyList(),anyBoolean());
    }
    @Test void changedAddressMustBeGeocoded() {
        setup();
        when(roads.pointForAddress("새주소")).thenReturn(new RoadRouteService.Point(37.3,127.3));
        service.resolve(1L,31L,List.of("출발","새주소"),false);
        verify(roads).pointForAddress("새주소");
        verify(roads,never()).pointForAddress("출발");
    }
    @Test void cannotUseOtherOwnersRequestOrAnonymous() {
        setup();
        assertThrows(BusinessException.class,()->service.resolve(2L,31L,List.of("출발","도착"),false));
        assertThrows(BusinessException.class,()->service.resolve(null,31L,List.of("출발","도착"),false));
        verifyNoInteractions(roads,stops);
    }
}
