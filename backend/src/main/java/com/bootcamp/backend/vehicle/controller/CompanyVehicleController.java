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
    @GetMapping("/{id}/schedule")
    public ApiResponse<List<com.bootcamp.backend.vehicle.service.CompanyVehicleScheduleStore.Entry>> schedule(
            @AuthenticationPrincipal LoginUser user, @PathVariable("id") Long id,
            @RequestParam("from") @org.springframework.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate from,
            @RequestParam("to") @org.springframework.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate to) {
        return ApiResponse.ok(service.schedule(user.userId(),id,from,to));
    }
    @GetMapping("/{id}/image") public org.springframework.http.ResponseEntity<byte[]> image(@AuthenticationPrincipal LoginUser user,
            @PathVariable("id") Long id) {
        var image=service.photo(user.userId(),id);
        return org.springframework.http.ResponseEntity.ok().header("Cache-Control","no-store")
            .header("X-Content-Type-Options","nosniff")
            .contentType(org.springframework.http.MediaType.parseMediaType(image.contentType())).body(image.bytes());
    }
    @PostMapping("/available") public ApiResponse<List<Response>> available(@AuthenticationPrincipal LoginUser user,
        @RequestBody com.bootcamp.backend.request.dto.ShipmentCreateRequest request) {
        return ApiResponse.ok(service.available(user.userId(),request));
    }
    @GetMapping public ApiResponse<List<Response>> list(@AuthenticationPrincipal LoginUser user) {
        return ApiResponse.ok(service.list(user.userId()));
    }
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<Response> create(@AuthenticationPrincipal LoginUser user,@Valid @RequestBody Request request) {
        return ApiResponse.ok(service.create(user.userId(),request));
    }
    @PostMapping("/{id}/approve") public ApiResponse<Response> approve(@AuthenticationPrincipal LoginUser user,
            @PathVariable("id") Long id) {
        return ApiResponse.ok(service.approve(user.userId(),id));
    }
    @PutMapping("/{id}") public ApiResponse<Response> update(@AuthenticationPrincipal LoginUser user,
            @PathVariable("id") Long id,@Valid @RequestBody Request request) {
        return ApiResponse.ok(service.update(user.userId(),id,request));
    }
}
