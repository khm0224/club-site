package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.*;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

/**
 * 실행 중인 서버를 조회하는 연결 확인 테스트.
 *
 * SpringBootTest / Ver18SpringTest를 사용하지 않습니다.
 * 새 서버나 임시 DB를 생성하지 않습니다.
 * 등록·수정·삭제 API를 호출하지 않습니다.
 */
class LiveRoundTripConnectionTest {

    private static String requiredEnv(String name) {
        String value = System.getenv(name);

        if (value == null || value.isBlank()) {
            throw new IllegalStateException(
                    "실행 전 환경변수를 설정하세요: " + name);
        }

        return value.trim();
    }

    private static boolean hasJsonValue(
            String json, String key, String literal) {

        String regex = "\""
                + Pattern.quote(key)
                + "\"\\s*:\\s*"
                + Pattern.quote(literal)
                + "(?=\\s*[,}\\]])";

        return Pattern.compile(regex).matcher(json).find();
    }

    @Test
    void frontendRegisteredRoundTripCanBeReadFromLiveServer()
            throws Exception {

        String baseUrl = System.getenv()
                .getOrDefault("SMOKE_BASE_URL", "http://localhost:8080")
                .replaceAll("/+$", "");

        String shipmentId = requiredEnv("SMOKE_SHIPMENT_ID");
        String token = requiredEnv("SMOKE_ACCESS_TOKEN");
        String expectedDelivery = requiredEnv("SMOKE_DELIVERY_ADDRESS");

        assertTrue(shipmentId.matches("\\d+"),
                "요청 번호는 숫자여야 합니다.");

        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/api/requests/" + shipmentId))
                .timeout(Duration.ofSeconds(20))
                .header("Authorization", "Bearer " + token)
                .header("Accept", "application/json")
                .GET()
                .build();

        HttpResponse<String> response = client.send(
                request,
                HttpResponse.BodyHandlers.ofString());

        assertEquals(200, response.statusCode(),
                "조회 실패. 서버 주소·로그인 토큰·요청 소유자를 확인하세요.");

        String json = response.body();

        assertTrue(
                hasJsonValue(json, "shipmentId", shipmentId),
                "등록한 요청 번호와 조회 결과가 다릅니다.");

        assertTrue(
                hasJsonValue(json, "tripType", "\"ROUND_TRIP\""),
                "왕복 유형이 저장·반환되지 않았습니다.");

        assertTrue(
                json.contains(expectedDelivery),
                "입력했던 최종 목적지가 조회되지 않습니다.");

        assertTrue(
                hasJsonValue(json, "returnsToOrigin", "true"),
                "회수 품목의 복귀 하차 정보가 조회되지 않습니다.");

        assertTrue(
                hasJsonValue(json, "returnsToOrigin", "false"),
                "일반 납품 화물 정보가 조회되지 않습니다.");

        System.out.println(
                "연결 확인 성공: 등록 요청 조회 / 왕복 / 최종 목적지 / 납품·회수 구분");
    }
}