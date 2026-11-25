package com.bootcamp.backend.request.controller;
import java.util.List;
import org.springframework.web.bind.annotation.*;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.request.service.RoadRouteService;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
public class RoadDistanceController {
    private final com.bootcamp.backend.request.service.RegistrationQuoteService quotes;
    @PostMapping("/api/requests/schedule-preview")
    public ApiResponse<com.bootcamp.backend.request.service.ScheduleTiming.Preview> schedule(
        @jakarta.validation.Valid @RequestBody com.bootcamp.backend.request.service.RegistrationQuoteService.ScheduleRequest request,
        @org.springframework.security.core.annotation.AuthenticationPrincipal com.bootcamp.backend.common.security.LoginUser user) {
        return ApiResponse.ok(quotes.schedule(user==null ? null : user.userId(),request));
    }
    public record AddressRequest(List<String> addresses, boolean roundTrip, Long sourceShipmentId) {}
    @PostMapping("/api/requests/road-distance")
    public ApiResponse<com.bootcamp.backend.request.service.RegistrationQuoteService.RoutePreview> distance(@RequestBody AddressRequest request,
        @org.springframework.security.core.annotation.AuthenticationPrincipal com.bootcamp.backend.common.security.LoginUser user) {
        return ApiResponse.ok(quotes.preview(user == null ? null : user.userId(), request.sourceShipmentId(), request.addresses(), request.roundTrip()));
    }

    @PostMapping("/api/requests/quotes")
    public ApiResponse<com.bootcamp.backend.request.service.RegistrationQuoteService.QuotePreview> quote(
        @jakarta.validation.Valid @RequestBody com.bootcamp.backend.request.service.RegistrationQuoteService.QuoteRequest request,
        @org.springframework.security.core.annotation.AuthenticationPrincipal com.bootcamp.backend.common.security.LoginUser user) {
        return ApiResponse.ok(quotes.quote(user == null ? null : user.userId(), request));
    }
}
