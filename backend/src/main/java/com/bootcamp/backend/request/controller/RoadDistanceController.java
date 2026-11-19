package com.bootcamp.backend.request.controller;
import java.util.List;
import org.springframework.web.bind.annotation.*;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.request.service.RoadRouteService;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
public class RoadDistanceController {
    private final RoadRouteService routes;
    public record AddressRequest(List<String> addresses, boolean roundTrip) {}
    @PostMapping("/api/requests/road-distance")
    public ApiResponse<RoadRouteService.Distance> distance(@RequestBody AddressRequest request) {
        return ApiResponse.ok(routes.fromAddresses(request.addresses(), request.roundTrip()).distance());
    }
}
