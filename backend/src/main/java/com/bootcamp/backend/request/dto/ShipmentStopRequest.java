package com.bootcamp.backend.request.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.bootcamp.backend.request.entity.StopType;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ShipmentStopRequest(
		// 경유지 작업 유형. 상차만(PICKUP), 하차만(DROPOFF), 둘 다(BOTH)
        StopType stopType,

        // 주소 검색에서 선택한 경유지 기본 주소. 필수, 최대 255자
        @NotBlank @Size(max = 255) String address,

        // 직접 입력한 상세 주소. 예: 3번 게이트, 지하 1층 하역장
        @Size(max = 255) String detailAddress,

        // 주소 검색 결과의 우편번호. 앞자리 0을 유지하도록 문자열로 받음
        @NotBlank @Size(max = 10) String zonecode,

        // 주소 검색 결과의 시·도. 예: 서울특별시, 경기도
        @NotBlank @Size(max = 30) String sido,

        // 주소 검색 결과의 시·군·구. 예: 강남구, 성남시 분당구
        @NotBlank @Size(max = 50) String sigungu,

        // 경유지 위도. 거리 계산에 사용하며 유효 범위는 -90~90
        @NotNull @DecimalMin("-90") @DecimalMax("90") BigDecimal lat,

        // 경유지 경도. 거리 계산에 사용하며 유효 범위는 -180~180
        @NotNull @DecimalMin("-180") @DecimalMax("180") BigDecimal lng,

        // 이 경유지의 대표 담당자 이름. 상·하차 공통으로 한 명을 받음
        @NotBlank @Size(max = 100) String contactName,

        // 대표 담당자의 연락처. 최대 20자이며 전화번호 형식은 별도 검증 필요
        @NotBlank @Size(max = 20) String contactPhone,

        // 경유지 작업 메모. 예: 도착 30분 전에 연락해 주세요. 상차 · 하차 메모와 같은 500자 (REPORT 25)
        @Size(max = 500, message = "경유지 메모는 500자 이하로 입력해 주세요.") String memo,

        // 이 경유지에 도착할 예정 날짜와 시각. 경유지 순서 검증에 사용
        LocalDateTime scheduledAt
        ) {
    public ShipmentStopRequest withScheduledAt(LocalDateTime at) {
        return new ShipmentStopRequest(stopType,address,detailAddress,zonecode,sido,sigungu,lat,lng,contactName,contactPhone,memo,at);
    }

//	public LocalDateTime scheduledAt() {
//		// TODO Auto-generated method stub
//		return null;
//	}
	
}
