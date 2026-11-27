package com.bootcamp.backend.common.policy;

import java.math.BigDecimal;
import java.math.RoundingMode;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 플랫폼 수수료 (fee 브랜치). 운임(화주 · 착불 수하인이 내는 돈) = 수수료 + 기사가 받는 돈.
 * 수수료율은 정산과 같은 app.settlement.commission-rate (기본 0.10). 반올림도 정산(Settlement.applyFare)과 같게 원 단위.
 * 기사 화면에는 운임 대신 driverPay(운임)만 보여 줌 → 기사는 "내가 받을 돈"만 봄 (ShipmentSummary.forDriver 등)
 * DTO 의 static 팩토리에서 쓰려고 값은 static 으로 들고 있음 (스프링이 띄울 때 한 번 채움)
 */
@Component
public class FeePolicy {

	private static volatile BigDecimal rate = new BigDecimal("0.10");

	public FeePolicy(@Value("${app.settlement.commission-rate:0.10}") BigDecimal configured) {
		rate = configured;
	}

	public static BigDecimal rate() {
		return rate;
	}

	/** 수수료 (원 단위 반올림) */
	public static BigDecimal commission(BigDecimal fare) {
		if (fare == null) {
			return null;
		}
		return fare.setScale(2, RoundingMode.HALF_UP).multiply(rate).setScale(0, RoundingMode.HALF_UP).setScale(2);
	}

	/** 기사가 받는 돈 = 운임 - 수수료 */
	public static BigDecimal driverPay(BigDecimal fare) {
		if (fare == null) {
			return null;
		}
		return fare.setScale(2, RoundingMode.HALF_UP).subtract(commission(fare));
	}
}
