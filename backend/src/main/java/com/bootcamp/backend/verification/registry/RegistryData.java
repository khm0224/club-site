package com.bootcamp.backend.verification.registry;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import com.bootcamp.backend.vehicle.entity.VehicleType;

/**
 * 가상 기관 데이터 (resources/mock/registry.json) 의 모양.
 * 실제 공공 API 의 대역이라 우리 DB 에 넣지 않습니다. 로드맵 10장.
 */
public record RegistryData(
		List<Person> people,
		List<License> licenses,
		List<FreightCert> freightCerts,
		List<Business> businesses,
		List<Carrier> carriers,
		List<Vehicle> vehicles) {

	/** 휴대폰 명의 (본인인증) */
	public record Person(String phone, String name) {
	}

	/** 운전면허 (경찰청 · 도로교통공단 역할) */
	public record License(String number, String name, LicenseStatus status, LocalDate expiresAt) {
	}

	/** 화물운송 종사자격 (교통안전공단 역할) */
	public record FreightCert(String number, String name, CertStatus status) {
	}

	/** 사업자 (국세청 역할). name · owner · openDate 는 승인 시 companies 행으로 복사 */
	public record Business(String number, String name, String owner, BusinessType type, LocalDate openDate,
			BusinessStatus status) {
	}

	/** 운송사 명단 (운송사 · 협회 역할). directDrivers = 직영 기사, consignees = 위·수탁(지입) 차주 */
	public record Carrier(String businessNumber, List<String> directDrivers, List<String> consignees) {
	}

	/** 차량 등록원부 (국토부 역할). consignee = 수탁 차주 이름 (null 이면 회사 차) */
	public record Vehicle(String plate, Usage usage, VehicleType vehicleType, BigDecimal tonnage, Owner owner,
			String consignee) {
	}

	/** 차량 명의. PERSON 이면 name, COMPANY 면 businessNumber */
	public record Owner(OwnerKind type, String name, String businessNumber) {
	}

	public enum LicenseStatus {
		VALID, SUSPENDED, REVOKED
	}

	public enum CertStatus {
		VALID, REVOKED
	}

	public enum BusinessType {
		SOLE_PROPRIETOR, CORPORATION
	}

	public enum BusinessStatus {
		ACTIVE, SUSPENDED, CLOSED
	}

	/** BUSINESS = 영업용(노란 번호판), PRIVATE = 자가용 */
	public enum Usage {
		BUSINESS, PRIVATE
	}

	public enum OwnerKind {
		PERSON, COMPANY
	}
}
