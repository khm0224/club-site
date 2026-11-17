package com.bootcamp.backend.user.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import java.io.IOException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import com.bootcamp.backend.common.exception.BusinessException;
import tools.jackson.databind.json.JsonMapper;

class LicenseOcrServiceTest {
    private static final byte[] JPG = java.util.HexFormat.of().parseHex("ffd8ff00");
    private final JsonMapper mapper = JsonMapper.builder().build();
    private HttpClient client;
    private HttpResponse<String> response;
    private LicenseOcrService service;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setup() throws Exception {
        client = mock(HttpClient.class);
        response = mock(HttpResponse.class);
        when(client.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(response);
        when(response.statusCode()).thenReturn(200);
        service = new LicenseOcrService("https://example.com/general", "test-secret", mapper, client);
    }

    private void fields(String... texts) {
        var fields = java.util.Arrays.stream(texts).map(text -> Map.of("inferText", text, "lineBreak", false)).toList();
        when(response.body()).thenReturn(mapper.writeValueAsString(Map.of("images",
                List.of(Map.of("inferResult", "SUCCESS", "fields", fields, "unknown", true)))));
    }

    private void fails(HttpStatus status, Runnable action) {
        assertEquals(status, assertThrows(BusinessException.class, action::run).getStatus());
    }

    @Test
    void extractsSplitFieldsAndSendsSecretOnlyToConfiguredEndpoint() throws Exception {
        fields("운전면허증", "11", "–", "23", "–", "456789", "–", "01");
        assertEquals("11-23-456789-01", service.recognize(JPG, "image/jpeg"));
        var capture = org.mockito.ArgumentCaptor.forClass(HttpRequest.class);
        verify(client).send(capture.capture(), any());
        assertEquals("https://example.com/general", capture.getValue().uri().toString());
        assertEquals("test-secret", capture.getValue().headers().firstValue("X-OCR-SECRET").orElseThrow());
        assertEquals(Duration.ofSeconds(30), capture.getValue().timeout().orElseThrow());
    }

    @Test
    void normalizesFullWidthDigitsAndDeduplicatesSameNumber() {
        fields("１１－２３－４５６７８９－０１", "11-23-456789-01");
        assertEquals("11-23-456789-01", service.recognize(JPG, "image/jpeg"));
    }

    @Test
    void acceptsPngAndUnseparatedNumber() {
        fields("112345678901");
        assertEquals("11-23-456789-01", service.recognize(
                java.util.HexFormat.of().parseHex("89504e470d0a1a0a00"), "image/png"));
    }

    @Test
    void rejectsAmbiguousMissingAndEmbeddedNumbers() {
        for (String text : List.of("11-23-456789-01 12-34-567890-12", "이름만 있음", "91123456789019")) {
            fields(text);
            fails(HttpStatus.UNPROCESSABLE_ENTITY, () -> service.recognize(JPG, "image/jpeg"));
        }
    }

    @Test
    void rejectsOversizedUnsupportedAndDisguisedFilesBeforeCallingOcr() {
        fails(HttpStatus.PAYLOAD_TOO_LARGE, () -> service.recognize(new byte[LicenseOcrService.MAX_BYTES + 1], "image/jpeg"));
        fails(HttpStatus.UNSUPPORTED_MEDIA_TYPE, () -> service.recognize(JPG, "image/heic"));
        fails(HttpStatus.UNSUPPORTED_MEDIA_TYPE, () -> service.recognize(JPG, null));
        fails(HttpStatus.BAD_REQUEST, () -> service.recognize(new byte[0], "image/jpeg"));
        fails(HttpStatus.BAD_REQUEST, () -> service.recognize(JPG, "image/png"));
        verifyNoInteractions(client);
    }

    @Test
    void missingOrUnsafeConfigurationDoesNotSendPhoto() {
        for (String url : List.of("", "http://example.com/general", "https://example.com/other")) {
            var invalid = new LicenseOcrService(url, "test", mapper, client);
            fails(HttpStatus.SERVICE_UNAVAILABLE, () -> invalid.recognize(JPG, "image/jpeg"));
        }
        var missingSecret = new LicenseOcrService("https://example.com/general", "", mapper, client);
        fails(HttpStatus.SERVICE_UNAVAILABLE, () -> missingSecret.recognize(JPG, "image/jpeg"));
        verifyNoInteractions(client);
    }

    @Test
    void upstreamFailureAndMalformedResponseReturnFriendlyErrors() {
        when(response.statusCode()).thenReturn(401);
        fails(HttpStatus.BAD_GATEWAY, () -> service.recognize(JPG, "image/jpeg"));
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn("not json");
        fails(HttpStatus.BAD_GATEWAY, () -> service.recognize(JPG, "image/jpeg"));
        when(response.body()).thenReturn("{\"images\":[{\"inferResult\":\"FAILURE\"}]}");
        fails(HttpStatus.UNPROCESSABLE_ENTITY, () -> service.recognize(JPG, "image/jpeg"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void networkTimeoutReturnsGatewayError() throws Exception {
        when(client.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
                .thenThrow(new IOException("upstream unavailable"));
        fails(HttpStatus.BAD_GATEWAY, () -> service.recognize(JPG, "image/jpeg"));
    }
}
