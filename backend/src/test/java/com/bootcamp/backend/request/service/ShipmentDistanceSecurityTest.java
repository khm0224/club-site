package com.bootcamp.backend.request.service;
import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.*;
import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.mockito.*;
import org.springframework.test.util.ReflectionTestUtils;
import com.bootcamp.backend.request.dto.*;
import com.bootcamp.backend.request.entity.*;
import com.bootcamp.backend.request.repository.*;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.*;
import com.bootcamp.backend.history.service.StatusHistoryService;
import com.bootcamp.backend.recurring.service.RecurringOfferService;
import com.bootcamp.backend.report.service.SanctionService;

class ShipmentDistanceSecurityTest {
    @Test void forgedDistanceAndCoordinatesAreNeverSaved() {
        var shipments = mock(ShipmentRepository.class);
        var users = mock(UserRepository.class);
        var members = mock(CompanyMemberRepository.class);
        var roads = mock(RoadRouteService.class);
        var sender = mock(User.class);
        when(users.getReferenceById(1L)).thenReturn(sender);
        when(sender.isPhoneVerified()).thenReturn(true);
        when(members.findFirstByUser_UserIdAndStatus(any(),any())).thenReturn(Optional.empty());
        var route = new RoadRouteService.AddressRoute(
            new RoadRouteService.Distance(100000,List.of(100000L)),
            List.of(new RoadRouteService.Point(37.5,127),new RoadRouteService.Point(36.5,128)));
        when(roads.fromAddresses(List.of("출발 주소","도착 주소"),false)).thenReturn(route);
        var service = new ShipmentServiceImpl(shipments,mock(ShipmentStopRepository.class),
            mock(ShipmentCargoItemRepository.class),mock(ShipmentAssignmentRepository.class),users,members,
            mock(StatusHistoryService.class),mock(RecurringOfferService.class),roads,
            new com.bootcamp.backend.vehicle.service.VehicleReturnPlanner(roads),mock(com.bootcamp.backend.vehicle.service.CompanyVehicleLoanService.class),mock(SavedRequestRouteService.class),
            new RegistrationTransactions(), new RegistrationQuoteService(mock(SavedRequestRouteService.class),roads,java.time.Clock.systemUTC()),
            mock(SanctionService.class),mock(com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService.class),mock(DeliveryEstimateStore.class));
        var req = new ShipmentCreateRequest();
        Map<String,Object> fields = new HashMap<>();
        fields.put("pickupAddress","출발 주소"); fields.put("deliveryAddress","도착 주소");
        for (String prefix : List.of("pickup","delivery")) {
            fields.put(prefix+"Zonecode","12345"); fields.put(prefix+"Sido","경기"); fields.put(prefix+"Sigungu","성남시");
            fields.put(prefix+"ContactName","담당자"); fields.put(prefix+"ContactPhone","01012345678");
            fields.put(prefix+"Lat",BigDecimal.ONE); fields.put(prefix+"Lng",BigDecimal.ONE);
        }
        fields.put("distanceKm",BigDecimal.ONE);
        fields.put("pickupAt",java.time.LocalDateTime.now().plusDays(2));
        fields.put("requiredTonnage",BigDecimal.ONE);
        fields.put("cargoPackagingType",PackagingType.values()[0]);
        fields.put("cargoQuantity",1);
        fields.put("cargoWeightKg",BigDecimal.TEN);
        fields.forEach((k,v)->ReflectionTestUtils.setField(req,k,v));
        var captured = ArgumentCaptor.forClass(Shipment.class);
        // Stop at first persistence call, after all fare/coordinate decisions.
        doThrow(new IllegalStateException("captured")).when(shipments).save(captured.capture());
        assertThrows(IllegalStateException.class,()->service.createWithResult(1L,req));
        var saved = captured.getValue();
        assertEquals(0,new BigDecimal("100.0").compareTo(saved.getDistanceKm()));
        assertEquals(0,new BigDecimal("220000").compareTo(saved.getEstimatedFare()));
        assertEquals(0,new BigDecimal("37.5").compareTo(saved.getPickupLat()));
        assertEquals(0,new BigDecimal("128").compareTo(saved.getDeliveryLng()));
        verify(roads).fromAddresses(List.of("출발 주소","도착 주소"),false);
    }
}
