package com.bootcamp.backend.verification.rule;

import java.util.Map;

import com.bootcamp.backend.common.util.BusinessNumbers;
import com.bootcamp.backend.common.util.Names;
import com.bootcamp.backend.user.entity.AffiliationType;
import com.bootcamp.backend.vehicle.entity.OwnerType;
import com.bootcamp.backend.verification.registry.RegistryData.OwnerKind;
import com.bootcamp.backend.verification.registry.RegistryData.Vehicle;

/**
 * 차량 명의 규칙 (로드맵 3-2 표, 7단계 4번). 기사 쪽과 차 쪽을 둘 다 봅니다.
 * DB 를 보지 않는 순수 규칙이라, 서비스가 기사 정보를 DriverProfile 로 모아서 넘깁니다.
 */
public final class VehicleOwnershipRule {

	private VehicleOwnershipRule() {
	}

	/**
	 * @param realName 본인인증 실명
	 * @param operatesIndependently 본인 사업체 보유 (drivers.operates_independently)
	 * @param activeMemberships 내 ACTIVE 운송사 소속: 사업자번호(숫자 10자리) → 소속 관계
	 */
	public record DriverProfile(String realName, boolean operatesIndependently,
			Map<String, AffiliationType> activeMemberships) {
	}

	/** allowed 면 ownerType(USER / COMPANY)과, COMPANY 면 명의 운송사 사업자번호 */
	public record Decision(boolean allowed, OwnerType ownerType, String companyBusinessNumber, String failMessage) {

		static Decision ownName() {
			return new Decision(true, OwnerType.USER, null, null);
		}

		static Decision company(String businessNumber) {
			return new Decision(true, OwnerType.COMPANY, businessNumber, null);
		}

		static Decision fail(String message) {
			return new Decision(false, null, null, message);
		}
	}

	public static Decision decide(Vehicle registered, DriverProfile driver) {
		if (registered.owner().type() == OwnerKind.PERSON) {
			return decideOwnName(registered, driver);
		}
		return decideCompany(registered, driver);
	}

	/** 본인 명의 차: 명의자 = 본인 + 본인 사업체 있음 + 지입 소속 아님 (개인 · 혼합) */
	private static Decision decideOwnName(Vehicle v, DriverProfile driver) {
		if (!Names.same(v.owner().name(), driver.realName())) {
			return Decision.fail("차량 명의자가 본인이 아닙니다.");
		}
		boolean jiip = driver.activeMemberships().containsValue(AffiliationType.JIIP);
		if (!driver.operatesIndependently() || jiip) {
			return Decision.fail("본인 명의 차량은 개인 · 혼합 기사만 등록할 수 있습니다.");
		}
		return Decision.ownName();
	}

	/** 운송사 명의 차: 그 운송사 ACTIVE 소속 + (지입 차 → 수탁 차주 = 본인 + JIIP / 회사 차 → DIRECT) */
	private static Decision decideCompany(Vehicle v, DriverProfile driver) {
		String businessNumber = BusinessNumbers.normalize(v.owner().businessNumber());
		AffiliationType affiliation = driver.activeMemberships().get(businessNumber);
		if (affiliation == null) {
			return Decision.fail("소속된 운송사의 차량이 아닙니다.");
		}
		if (v.consignee() != null) {
			if (!Names.same(v.consignee(), driver.realName())) {
				return Decision.fail("이 차량의 수탁 차주가 본인이 아닙니다.");
			}
			if (affiliation != AffiliationType.JIIP) {
				return Decision.fail("지입 차량은 지입 소속으로 인증한 기사만 등록할 수 있습니다.");
			}
			return Decision.company(businessNumber);
		}
		if (affiliation != AffiliationType.DIRECT) {
			return Decision.fail("지입 기사는 본인이 수탁 차주인 차량만 등록할 수 있습니다.");
		}
		return Decision.company(businessNumber);
	}
}
