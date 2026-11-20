package com.bootcamp.backend.vehicle.controller;

import java.util.List;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.vehicle.service.CompanyVehicleService;
import com.bootcamp.backend.vehicle.service.CompanyVehicleService.*;

@RestController
@RequestMapping("/api/companies/me/vehicles")
@RequiredArgsConstructor
public class CompanyVehicleController {
    private final CompanyVehicleService service;
    @GetMapping public ApiResponse<List<Response>> list(@AuthenticationPrincipal LoginUser user) {
        return ApiResponse.ok(service.list(user.userId()));
    }
    @GetMapping("/drivers") public ApiResponse<List<DriverOption>> drivers(@AuthenticationPrincipal LoginUser user) {
        return ApiResponse.ok(service.driverOptions(user.userId()));
    }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Response> create(@AuthenticationPrincipal LoginUser user,@Valid @RequestBody Request request) {
        return ApiResponse.ok(service.create(user.userId(),request));
    }
    @PutMapping("/{id}") public ApiResponse<Response> update(@AuthenticationPrincipal LoginUser user,
            @PathVariable Long id,@Valid @RequestBody Request request) {
        return ApiResponse.ok(service.update(user.userId(),id,request));
    }
}
