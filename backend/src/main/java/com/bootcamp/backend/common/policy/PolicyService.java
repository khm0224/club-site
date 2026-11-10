package com.bootcamp.backend.common.policy;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.regex.Pattern;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import com.bootcamp.backend.common.exception.BusinessException;

/**
 * 약관 · 개인정보 원문 (S4, 2차_내용 10번 #13 보관 위치).
 * 원문은 resources/policies/{type}/{version}.md — 문구를 바꾸면 새 버전 파일을 추가하고 PolicyVersions 를 올림.
 * 옛 파일은 지우지 않음 → users.terms_version 으로 그 회원이 동의한 원문을 언제든 다시 볼 수 있음.
 */
@Service
public class PolicyService {

	/** type → 지금 동의받는 버전 */
	private static final Map<String, String> CURRENT = Map.of(
			"terms", PolicyVersions.TERMS,
			"privacy", PolicyVersions.PRIVACY);

	/** 버전 값 모양 (파일 경로에 들어가므로 ../ 같은 값은 막음) */
	private static final Pattern VERSION = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");

	public record PolicyText(String type, String version, String content) {
	}

	public PolicyText get(String type, String version) {
		String current = CURRENT.get(type);
		if (current == null) {
			throw BusinessException.notFound("없는 문서입니다.");
		}
		String v = (version == null || version.isBlank()) ? current : version.trim();
		if (!VERSION.matcher(v).matches()) {
			throw BusinessException.notFound("없는 버전입니다.");
		}
		ClassPathResource file = new ClassPathResource("policies/" + type + "/" + v + ".md");
		if (!file.exists()) {
			throw BusinessException.notFound("없는 버전입니다.");
		}
		try (InputStream in = file.getInputStream()) {
			return new PolicyText(type, v, new String(in.readAllBytes(), StandardCharsets.UTF_8));
		} catch (IOException e) {
			throw new IllegalStateException("약관 파일을 읽지 못했습니다: " + file.getPath(), e);
		}
	}
}
