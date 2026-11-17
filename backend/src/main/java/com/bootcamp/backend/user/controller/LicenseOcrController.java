package com.bootcamp.backend.user.controller;

import java.io.IOException;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.ApiResponse;
import com.bootcamp.backend.user.service.LicenseOcrService;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
public class LicenseOcrController {
    private final LicenseOcrService service;

    /** 회원가입 전 호출. multipart가 아닌 JPG/PNG 바이너리 본문을 받는다. */
    @PostMapping("/api/auth/license/recognize")
    public ResponseEntity<ApiResponse<Map<String, String>>> recognize(HttpServletRequest request) {
        if (request.getContentLengthLong() > LicenseOcrService.MAX_BYTES) {
            throw new BusinessException(HttpStatus.PAYLOAD_TOO_LARGE, "4 MiB 이하의 사진을 선택해 주세요.");
        }
        byte[] image;
        try {
            // Content-Length가 없어도 제한보다 한 바이트만 더 읽어 과도한 메모리 사용을 막는다.
            image = request.getInputStream().readNBytes(LicenseOcrService.MAX_BYTES + 1);
        } catch (IOException e) {
            throw BusinessException.badRequest("사진 업로드를 완료하지 못했습니다.");
        }
        String number = service.recognize(image, request.getContentType());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok(Map.of("licenseNumber", number)));
    }
}
