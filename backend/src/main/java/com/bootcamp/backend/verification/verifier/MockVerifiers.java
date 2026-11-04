package com.bootcamp.backend.verification.verifier;

import static com.bootcamp.backend.verification.verifier.CheckItem.BUSINESS;
import static com.bootcamp.backend.verification.verifier.CheckItem.CARRIER;
import static com.bootcamp.backend.verification.verifier.CheckItem.FREIGHT_CERT;
import static com.bootcamp.backend.verification.verifier.CheckItem.LICENSE;
import static com.bootcamp.backend.verification.verifier.CheckItem.VEHICLE;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Component;

import com.bootcamp.backend.common.util.BusinessNumbers;
import com.bootcamp.backend.common.util.Names;
import com.bootcamp.backend.user.entity.AffiliationType;
import com.bootcamp.backend.vehicle.entity.VehicleType;
import com.bootcamp.backend.verification.registry.MockRegistry;
import com.bootcamp.backend.verification.registry.RegistryData.Business;
import com.bootcamp.backend.verification.registry.RegistryData.BusinessStatus;
import com.bootcamp.backend.verification.registry.RegistryData.Carrier;
import com.bootcamp.backend.verification.registry.RegistryData.CertStatus;
import com.bootcamp.backend.verification.registry.RegistryData.FreightCert;
import com.bootcamp.backend.verification.registry.RegistryData.License;
import com.bootcamp.backend.verification.registry.RegistryData.Person;
import com.bootcamp.backend.verification.registry.RegistryData.Usage;
import com.bootcamp.backend.verification.registry.RegistryData.Vehicle;

/**
 * 가상 기관 데이터(MockRegistry)로 하는 검증기 구현 전부.
 * 실제 API 로 바꿀 때는 그 인터페이스만 새로 구현하고 @Primary 를 붙이면 됩니다 (예: NtsBusinessVerifier).
 */
@Component
public class MockVerifiers implements IdentityVerifier, LicenseVerifier, FreightCertVerifier, BusinessVerifier,
		CarrierVerifier, VehicleVerifier {

	private final MockRegistry registry;

	public MockVerifiers(MockRegistry registry) {
		this.registry = registry;
	}

	// ===== 본인인증 =====

	@Override
	public Optional<String> findName(String phone) {
		return registry.person(phone).map(Person::name);
	}

	// ===== 운전면허 =====

	@Override
	public CheckResult verify(String licenseNumber, LocalDate expiryInput, String realName, LocalDate today) {
		if (!Formats.isLicenseNumber(licenseNumber)) {
			return CheckResult.fail(LICENSE, "면허번호 형식이 올바르지 않습니다. (예: 11-22-123456-01)");
		}
		Optional<License> found = registry.license(licenseNumber);
		if (found.isEmpty()) {
			return CheckResult.fail(LICENSE, "등록되지 않은 면허번호입니다.");
		}
		License l = found.get();
		switch (l.status()) {
			case SUSPENDED -> {
				return CheckResult.fail(LICENSE, "정지된 면허입니다.");
			}
			case REVOKED -> {
				return CheckResult.fail(LICENSE, "취소된 면허입니다.");
			}
			case VALID -> {
			}
		}
		if (l.expiresAt().isBefore(today)) {
			return CheckResult.fail(LICENSE, "유효기간이 지났습니다.");
		}
		if (!Names.same(l.name(), realName)) {
			return CheckResult.fail(LICENSE, "이름이 일치하지 않습니다.");
		}
		if (expiryInput != null && !expiryInput.equals(l.expiresAt())) {
			return CheckResult.fail(LICENSE, "유효기간이 등록 정보와 다릅니다.");
		}
		return CheckResult.pass(LICENSE, "정상");
	}

	// ===== 화물운송 자격 =====

	@Override
	public CheckResult verify(String certNumber, String realName) {
		if (!Formats.isFreightCertNumber(certNumber)) {
			return CheckResult.fail(FREIGHT_CERT, "자격번호 형식이 올바르지 않습니다. (예: 2024-001234)");
		}
		Optional<FreightCert> found = registry.freightCert(certNumber);
		if (found.isEmpty()) {
			return CheckResult.fail(FREIGHT_CERT, "등록되지 않은 자격번호입니다.");
		}
		FreightCert c = found.get();
		if (c.status() != CertStatus.VALID) {
			return CheckResult.fail(FREIGHT_CERT, "취소된 자격입니다.");
		}
		if (!Names.same(c.name(), realName)) {
			return CheckResult.fail(FREIGHT_CERT, "이름이 일치하지 않습니다.");
		}
		return CheckResult.pass(FREIGHT_CERT, "정상");
	}

	// ===== 사업자 =====

	@Override
	public Optional<Business> find(String businessNumber) {
		return registry.business(businessNumber);
	}

	@Override
	public CheckResult verifyOwner(String businessNumber, String realName) {
		if (!BusinessNumbers.isValid(businessNumber)) {
			return CheckResult.fail(BUSINESS, "사업자등록번호가 올바르지 않습니다.");
		}
		Optional<Business> found = registry.business(businessNumber);
		if (found.isEmpty()) {
			return CheckResult.fail(BUSINESS, "등록되지 않은 사업자번호입니다.");
		}
		Business b = found.get();
		Optional<String> statusProblem = statusProblem(b.status());
		if (statusProblem.isPresent()) {
			return CheckResult.fail(BUSINESS, statusProblem.get());
		}
		if (!Names.same(b.owner(), realName)) {
			return CheckResult.fail(BUSINESS, "대표자가 본인이 아닙니다.");
		}
		return CheckResult.pass(BUSINESS, "계속사업자");
	}

	@Override
	public CheckResult verifyAuthenticity(String businessNumber, String representativeName, LocalDate openDate) {
		Optional<Business> found = BusinessNumbers.isValid(businessNumber) ? registry.business(businessNumber)
				: Optional.empty();
		if (found.isEmpty()) {
			return CheckResult.fail(BUSINESS, "가입한 사업자번호가 확인되지 않습니다. 번호가 틀렸다면 새로 가입해 주세요.");
		}
		Business b = found.get();
		Optional<String> statusProblem = statusProblem(b.status());
		if (statusProblem.isPresent()) {
			return CheckResult.fail(BUSINESS, statusProblem.get());
		}
		if (!Names.same(b.owner(), representativeName)) {
			return CheckResult.fail(BUSINESS, "대표자명이 일치하지 않습니다.");
		}
		if (openDate == null || !openDate.equals(b.openDate())) {
			return CheckResult.fail(BUSINESS, "개업일자가 일치하지 않습니다.");
		}
		return CheckResult.pass(BUSINESS, "계속사업자");
	}

	private static Optional<String> statusProblem(BusinessStatus status) {
		return switch (status) {
			case ACTIVE -> Optional.empty();
			case SUSPENDED -> Optional.of("휴업 중인 사업자입니다.");
			case CLOSED -> Optional.of("폐업한 사업자입니다.");
		};
	}

	// ===== 소속 운송사 =====

	@Override
	public CheckResult verify(String carrierBusinessNumber, AffiliationType affiliationType, String realName) {
		if (!BusinessNumbers.isValid(carrierBusinessNumber)) {
			return CheckResult.fail(CARRIER, "운송사 사업자등록번호가 올바르지 않습니다.");
		}
		Optional<Business> business = registry.business(carrierBusinessNumber);
		Optional<Carrier> carrier = registry.carrier(carrierBusinessNumber);
		if (business.isEmpty() || carrier.isEmpty()) {
			return CheckResult.fail(CARRIER, "등록된 운송사가 아닙니다.");
		}
		if (business.get().status() != BusinessStatus.ACTIVE) {
			return CheckResult.fail(CARRIER, "영업 중인 운송사가 아닙니다.");
		}
		String carrierName = business.get().name();
		boolean direct = affiliationType == AffiliationType.DIRECT;
		List<String> roster = direct ? carrier.get().directDrivers() : carrier.get().consignees();
		String rosterName = direct ? "직영 기사" : "위·수탁 차주";
		boolean listed = roster != null && roster.stream().anyMatch(n -> Names.same(n, realName));
		if (!listed) {
			return CheckResult.fail(CARRIER, carrierName + "의 " + rosterName + " 명단에 없습니다.");
		}
		return CheckResult.pass(CARRIER, carrierName + " " + rosterName);
	}

	// ===== 차량 =====

	@Override
	public VehicleCheck verify(String plateNumber, VehicleType vehicleType, BigDecimal tonnage) {
		if (!Formats.isPlateNumber(plateNumber)) {
			return new VehicleCheck(CheckResult.fail(VEHICLE, "차량번호 형식이 올바르지 않습니다. (예: 경기12바3456)"), null);
		}
		Optional<Vehicle> found = registry.vehicle(plateNumber);
		if (found.isEmpty()) {
			return new VehicleCheck(CheckResult.fail(VEHICLE, "등록되지 않은 차량번호입니다."), null);
		}
		Vehicle v = found.get();
		if (v.usage() != Usage.BUSINESS) {
			return new VehicleCheck(CheckResult.fail(VEHICLE, "자가용 차량은 등록할 수 없습니다. (영업용 노란 번호판만 가능)"), null);
		}
		if (v.vehicleType() != vehicleType || tonnage == null || v.tonnage().compareTo(tonnage) != 0) {
			return new VehicleCheck(CheckResult.fail(VEHICLE, "차종 또는 톤수가 등록 정보와 다릅니다."), null);
		}
		return new VehicleCheck(CheckResult.pass(VEHICLE, "영업용 등록 차량"), v);
	}
}
