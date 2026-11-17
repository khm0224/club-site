package com.bootcamp.backend.user.service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Duration;
import java.util.Base64;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import com.bootcamp.backend.common.exception.BusinessException;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import tools.jackson.databind.json.JsonMapper;

/** 사진과 전체 OCR 응답은 저장하지 않고 면허번호만 반환한다. 면허 진위 검증과는 별개다. */
@Service
public class LicenseOcrService {
    public static final int MAX_BYTES = 4 * 1024 * 1024;
    private static final String SEP = "[ \\t]*(?:[-‐‑‒–—−][ \\t]*)?";
    private static final Pattern NUMBER = Pattern.compile(
            "(?<![0-9])([0-9]{2})" + SEP + "([0-9]{2})" + SEP + "([0-9]{6})" + SEP + "([0-9]{2})(?![0-9])");
    private final String url;
    private final String secret;
    private final JsonMapper mapper;
    private final HttpClient client;

    @Autowired
    public LicenseOcrService(@Value("${app.ocr.url:}") String url,
            @Value("${app.ocr.secret:}") String secret, JsonMapper mapper) {
        this(url, secret, mapper, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10))
                .followRedirects(HttpClient.Redirect.NEVER).build());
    }

    LicenseOcrService(String url, String secret, JsonMapper mapper, HttpClient client) {
        this.url = url.trim();
        this.secret = secret.trim();
        this.mapper = mapper;
        this.client = client;
    }

    public String recognize(byte[] image, String contentType) {
        if (image.length > MAX_BYTES) {
            throw new BusinessException(HttpStatus.PAYLOAD_TOO_LARGE, "4 MiB 이하의 사진을 선택해 주세요.");
        }
        String format;
        byte[] signature;
        if ("image/jpeg".equals(contentType)) {
            format = "jpg";
            signature = java.util.HexFormat.of().parseHex("ffd8ff");
        } else if ("image/png".equals(contentType)) {
            format = "png";
            signature = java.util.HexFormat.of().parseHex("89504e470d0a1a0a");
        } else {
            throw new BusinessException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "JPG 또는 PNG 사진을 선택해 주세요.");
        }
        if (image.length < signature.length
                || !java.util.Arrays.equals(signature, java.util.Arrays.copyOf(image, signature.length))) {
            throw BusinessException.badRequest("사진 파일 형식을 확인해 주세요.");
        }
        URI endpoint;
        try {
            endpoint = URI.create(url);
            if (secret.isBlank() || !"https".equalsIgnoreCase(endpoint.getScheme())
                    || endpoint.getHost() == null || endpoint.getUserInfo() != null
                    || !endpoint.getPath().endsWith("/general")) {
                throw new IllegalArgumentException();
            }
        } catch (IllegalArgumentException e) {
            throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "서버의 CLOVA OCR 설정이 필요합니다. 직접 입력해 주세요.");
        }
        OcrResponse result;
        try {
            String body = mapper.writeValueAsString(Map.of(
                    "version", "V2", "requestId", UUID.randomUUID().toString(),
                    "timestamp", System.currentTimeMillis(), "lang", "ko", "enableTableDetection", false,
                    "images", List.of(Map.of("format", format, "name", "license",
                            "data", Base64.getEncoder().encodeToString(image)))));
            HttpRequest request = HttpRequest.newBuilder(endpoint).timeout(Duration.ofSeconds(30))
                    .header("Content-Type", "application/json").header("X-OCR-SECRET", secret)
                    .POST(HttpRequest.BodyPublishers.ofString(body)).build();
            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new BusinessException(HttpStatus.BAD_GATEWAY, "CLOVA OCR 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.");
            }
            result = mapper.readValue(response.body(), OcrResponse.class);
        } catch (BusinessException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw connectionError();
        } catch (Exception e) {
            // 원본 응답 · 사진 · 비밀키를 로그나 오류 메시지에 남기지 않는다.
            throw connectionError();
        }
        if (result != null && result.images() != null && !result.images().isEmpty()) {
            OcrImage first = result.images().getFirst();
            if (first != null && "SUCCESS".equals(first.inferResult()) && first.fields() != null) {
                StringBuilder text = new StringBuilder();
                for (OcrField field : first.fields()) {
                    if (field != null && field.inferText() != null) {
                        text.append(field.inferText()).append(field.lineBreak() ? '\n' : ' ');
                    }
                }
                var matcher = NUMBER.matcher(Normalizer.normalize(text, Normalizer.Form.NFKC));
                var numbers = new HashSet<String>();
                while (matcher.find()) {
                    numbers.add(String.join("-", matcher.group(1), matcher.group(2), matcher.group(3), matcher.group(4)));
                }
                if (numbers.size() == 1) return numbers.iterator().next();
            }
        }
        throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY,
                "면허번호를 하나로 확인할 수 없습니다. 다시 촬영하거나 직접 입력해 주세요.");
    }

    private static BusinessException connectionError() {
        return new BusinessException(HttpStatus.BAD_GATEWAY, "OCR 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record OcrResponse(List<OcrImage> images) { }
    @JsonIgnoreProperties(ignoreUnknown = true)
    record OcrImage(String inferResult, List<OcrField> fields) { }
    @JsonIgnoreProperties(ignoreUnknown = true)
    record OcrField(String inferText, boolean lineBreak) { }
}
