package com.bootcamp.backend.common.util;

/** 이름 비교는 공백을 모두 지우고 비교합니다 ("김 기사" = "김기사"). */
public final class Names {

	private Names() {
	}

	public static boolean same(String a, String b) {
		if (a == null || b == null) {
			return false;
		}
		return a.replaceAll("\\s", "").equals(b.replaceAll("\\s", ""));
	}
}
