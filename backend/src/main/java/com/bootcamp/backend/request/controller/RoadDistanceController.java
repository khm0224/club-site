package com.bootcamp.backend.request.controller;
import java.util.List;
import org.springframework.web.bind.annotation.*;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.request.service.RoadRouteService;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
public class RoadDistanceController {
    private final com.bootcamp.backend.request.service.SavedRequestRouteService routes;
    public record AddressRequest(List<String> addresses, boolean roundTrip, Long sourceShipmentId) {}
    @PostMapping("/api/requests/road-distance")
    public ApiResponse<RoadRouteService.Distance> distance(@RequestBody AddressRequest request,
        @org.springframework.security.core.annotation.AuthenticationPrincipal com.bootcamp.backend.common.security.LoginUser user) {
        return ApiResponse.ok(routes.resolve(user == null ? null : user.userId(), request.sourceShipmentId(), request.addresses(), request.roundTrip()).distance());
    }
}
