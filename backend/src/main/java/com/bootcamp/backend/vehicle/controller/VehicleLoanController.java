package com.bootcamp.backend.vehicle.controller;

import java.time.LocalDateTime;
import java.util.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.request.service.RegistrationQuoteService;
import com.bootcamp.backend.vehicle.service.*;

@RestController
@RequiredArgsConstructor
public class VehicleLoanController {
    private final RegistrationQuoteService quotes;
    private final VehicleReturnPlanner planner;
    private final CompanyVehicleLoanService loans;
    @GetMapping("/api/assignments/vehicle-loans")
    public ApiResponse<List<CompanyVehicleLoanService.View>> pending(@AuthenticationPrincipal LoginUser user) {
        return ApiResponse.ok(loans.pendingForDriver(user.userId()));
    }
    public record PreviewRequest(@NotNull UUID quoteId,@Min(1) int vehicleNumber,
        @NotNull LocalDateTime pickupAt,@NotNull @Size(max=1) List<LocalDateTime> stopTimes,
        LocalDateTime deliveryAt,@NotNull @Valid VehicleReturnPlanner.Settings settings) {}
    @PostMapping("/api/requests/vehicle-return-preview")
    public ApiResponse<VehicleReturnPlanner.Preview> preview(@AuthenticationPrincipal LoginUser user,@Valid @RequestBody PreviewRequest request) {
        var context=quotes.returnContext(user.userId(),request.quoteId(),request.vehicleNumber(),request.pickupAt(),request.stopTimes(),request.deliveryAt());
        return ApiResponse.ok(planner.calculate(request.settings(),context.pickupAddress(),context.deliveryAddress(),context.roundTrip(),context.route(),context.deliveryAt()));
    }
    @GetMapping("/api/requests/{id}/vehicle-loan")
    public ApiResponse<CompanyVehicleLoanService.View> view(@AuthenticationPrincipal LoginUser user,@PathVariable(name="id") Long id) {
        return ApiResponse.ok(loans.view(user.userId(),id));
    }
    public record Action(@Size(max=500) String reason) {}
    @PostMapping("/api/requests/{id}/vehicle-loan/{action:start|report|confirm|hold}")
    public ApiResponse<CompanyVehicleLoanService.View> action(@AuthenticationPrincipal LoginUser user,@PathVariable(name="id") Long id,
            @PathVariable(name="action") String action,@Valid @RequestBody(required=false) Action request) {
        return ApiResponse.ok(loans.action(user.userId(),id,action,request==null ? null : request.reason()));
    }
}
