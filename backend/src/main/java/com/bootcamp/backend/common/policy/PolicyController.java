package com.bootcamp.backend.common.policy;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.bootcamp.backend.common.response.ApiResponse;

import lombok.RequiredArgsConstructor;

/** 약관 · 개인정보 원문 (S4, A). 비로그인 허용 (SecurityConfig) */
@RestController
@RequestMapping("/api/policies")
@RequiredArgsConstructor
public class PolicyController {

	private final PolicyService policyService;

	/**
	 * type = terms | privacy. version 을 빼면 지금 가입할 때 동의받는 버전.
	 * 이름("type" · "version")을 꼭 적음: Eclipse 컴파일러는 -parameters 가 없어 생략하면 Eclipse 로 띄운 서버만 500
	 */
	@GetMapping("/{type}")
	public ApiResponse<PolicyService.PolicyText> get(@PathVariable("type") String type,
			@RequestParam(name = "version", required = false) String version) {
		return ApiResponse.ok(policyService.get(type, version));
	}
}
