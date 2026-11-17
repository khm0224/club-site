package com.bootcamp.backend.user.controller;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.exception.GlobalExceptionHandler;
import com.bootcamp.backend.user.service.LicenseOcrService;

class LicenseOcrControllerTest {
    private LicenseOcrService service;
    private MockMvc mvc;

    @BeforeEach
    void setup() {
        service = mock(LicenseOcrService.class);
        mvc = MockMvcBuilders.standaloneSetup(new LicenseOcrController(service))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    @Test
    void binaryUploadReturnsOnlyNumberWithNoStore() throws Exception {
        byte[] photo = { 1, 2, 3 };
        when(service.recognize(photo, "image/jpeg")).thenReturn("11-23-456789-01");
        mvc.perform(post("/api/auth/license/recognize").contentType("image/jpeg").content(photo))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.licenseNumber").value("11-23-456789-01"));
    }

    @Test
    void oversizedRequestIsRejectedBeforeRecognition() throws Exception {
        mvc.perform(post("/api/auth/license/recognize").contentType("image/jpeg")
                .content(new byte[LicenseOcrService.MAX_BYTES + 1]))
                .andExpect(status().is(413)).andExpect(jsonPath("$.success").value(false));
        verifyNoInteractions(service);
    }

    @Test
    void recognitionFailureUsesCommonErrorEnvelope() throws Exception {
        when(service.recognize(any(), any())).thenThrow(new BusinessException(
                HttpStatus.UNPROCESSABLE_ENTITY, "다시 촬영해 주세요."));
        mvc.perform(post("/api/auth/license/recognize").contentType("image/png").content(new byte[] { 1 }))
                .andExpect(status().is(422)).andExpect(jsonPath("$.message").value("다시 촬영해 주세요."));
    }
}
