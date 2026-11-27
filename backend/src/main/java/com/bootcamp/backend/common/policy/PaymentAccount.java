package com.bootcamp.backend.common.policy;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 화주(선불 · 후불) · 착불 수하인이 입금할 플랫폼 계좌 (fee 브랜치, app.payment.*). 시연용 기본값.
 * DTO 의 static 팩토리(PaymentInfo · PublicPaymentResponse)에서 쓰려고 static 으로 들고 있음
 */
@Component
public class PaymentAccount {

	private static volatile String bank = "화물은행";
	private static volatile String account = "000-0000-0000-00";
	private static volatile String holder = "(주)화물잇다";

	public PaymentAccount(@Value("${app.payment.bank:화물은행}") String b,
			@Value("${app.payment.account:000-0000-0000-00}") String a,
			@Value("${app.payment.holder:(주)화물잇다}") String h) {
		bank = b;
		account = a;
		holder = h;
	}

	public static String bank() {
		return bank;
	}

	public static String account() {
		return account;
	}

	public static String holder() {
		return holder;
	}
}
