package com.bootcamp.backend.request.controller;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.net.http.*;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;
import com.bootcamp.backend.common.exception.BusinessException;
class RoadDistanceControllerTest {
    final RoadDistanceController.Point a = new RoadDistanceController.Point(37.5,127);
    final RoadDistanceController.Point b = new RoadDistanceController.Point(35.2,129);
    @Test void roundTripSumsOutboundSectionsAndSeparateReturn() throws Exception {
        HttpClient client = mock(HttpClient.class);
        @SuppressWarnings("unchecked") HttpResponse<String> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn(
            """ 
            {"routes":[{"result_code":0,"sections":[{"distance":12000},{"distance":23000}]}]}
            """,
            """
            {"routes":[{"result_code":0,"sections":[{"distance":40000}]}]}
            """);
        when(client.send(any(HttpRequest.class), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any())).thenReturn(response);
        var service = new RoadDistanceController("test",new ObjectMapper(),client);
        var via = new RoadDistanceController.Point(36.5,128);
        var result = service.distance(new RoadDistanceController.RouteRequest(List.of(a,via,b,a),true)).getData();
        assertEquals(75000,result.distanceMeters());
        assertEquals(List.of(12000L,23000L,40000L),result.segmentMeters());
        var requests = org.mockito.ArgumentCaptor.forClass(HttpRequest.class);
        verify(client,times(2)).send(requests.capture(),org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any());
        assertTrue(requests.getAllValues().getFirst().uri().toString().contains("waypoints="));
        assertFalse(requests.getAllValues().getLast().uri().toString().contains("waypoints="));
    }
    @Test void invalidCoordinatesAndMissingKeyNeverCallProvider() {
        HttpClient client = mock(HttpClient.class);
        var service = new RoadDistanceController("",new ObjectMapper(),client);
        assertThrows(BusinessException.class,()->service.distance(new RoadDistanceController.RouteRequest(List.of(a,b),false)));
        assertThrows(BusinessException.class,()->service.distance(new RoadDistanceController.RouteRequest(List.of(new RoadDistanceController.Point(Double.NaN,127),b),false)));
        verifyNoInteractions(client);
    }
    @Test void routeFailureDoesNotReturnZero() throws Exception {
        HttpClient client = mock(HttpClient.class);
        @SuppressWarnings("unchecked") HttpResponse<String> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn("""
            {"routes":[{"result_code":104}]}
            """);
        when(client.send(any(HttpRequest.class),org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any())).thenReturn(response);
        var service = new RoadDistanceController("test",new ObjectMapper(),client);
        assertThrows(BusinessException.class,()->service.distance(new RoadDistanceController.RouteRequest(List.of(a,b),false)));
    }
}
