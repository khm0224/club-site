package com.bootcamp.backend.file;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 내 PC 폴더에 저장 (3차 A1, 팀 결정: 우선 각자 PC).
 * - 기본 위치 = 홈 폴더/club-site-uploads → 맥 /Users/이름/club-site-uploads, 윈도우 C:\Users\이름\club-site-uploads
 *   바꾸려면 환경변수 APP_UPLOAD_DIR (= app.upload.dir). application.properties 는 건드리지 않음
 * - 경로는 Path 로만 이어 붙임 (/ · \ 를 직접 쓰지 않음 → 맥 · 윈도우 같은 코드)
 * - key 모양을 정규식으로 확인하고, 만든 경로가 저장 폴더 밖이면 거절 (경로 벗어나기 방지)
 * - 웹으로 바로 열리는 경로가 아님. 내려 주기는 /api/files 가 권한을 확인한 뒤 (2단계)
 */
@Component
public class LocalFileStorage implements FileStorage {

	private static final Pattern CATEGORY = Pattern.compile("[a-z]{1,20}");
	private static final Pattern EXTENSION = Pattern.compile("jpg|png");
	private static final Pattern KEY = Pattern.compile("([a-z]{1,20})/([0-9a-f]{32}\\.(jpg|png))");

	private final Path root;

	public LocalFileStorage(@Value("${app.upload.dir:${user.home}/club-site-uploads}") String root) {
		this.root = Paths.get(root).toAbsolutePath().normalize();
	}

	@Override
	public String save(String category, byte[] bytes, String extension) {
		if (!CATEGORY.matcher(category).matches() || !EXTENSION.matcher(extension).matches()) {
			throw new IllegalArgumentException("저장 분류 · 확장자가 올바르지 않습니다: " + category + ", " + extension);
		}
		String key = category + "/" + UUID.randomUUID().toString().replace("-", "") + "." + extension;
		Path target = resolve(key).orElseThrow();
		try {
			Files.createDirectories(target.getParent());
			// 임시 파일에 다 쓴 뒤 이름만 바꿈 → 쓰다 실패해도 반쯤 쓴 파일이 남지 않음
			Path temp = Files.createTempFile(target.getParent(), "upload-", ".tmp");
			try {
				Files.write(temp, bytes);
				Files.move(temp, target, StandardCopyOption.ATOMIC_MOVE);
			} finally {
				Files.deleteIfExists(temp);
			}
		} catch (IOException e) {
			throw new UncheckedIOException("파일을 저장하지 못했습니다: " + key, e);
		}
		return key;
	}

	@Override
	public Optional<byte[]> read(String key) {
		Optional<Path> path = resolve(key);
		if (path.isEmpty() || !Files.isRegularFile(path.get())) {
			return Optional.empty();
		}
		try {
			return Optional.of(Files.readAllBytes(path.get()));
		} catch (IOException e) {
			throw new UncheckedIOException("파일을 읽지 못했습니다: " + key, e);
		}
	}

	@Override
	public boolean delete(String key) {
		Optional<Path> path = resolve(key);
		if (path.isEmpty()) {
			return false;
		}
		try {
			return Files.deleteIfExists(path.get());
		} catch (IOException e) {
			throw new UncheckedIOException("파일을 지우지 못했습니다: " + key, e);
		}
	}

	/** 저장 폴더 (테스트 · 로그용) */
	public Path root() {
		return root;
	}

	/** key → 실제 경로. key 모양이 다르거나 저장 폴더 밖이면 empty */
	private Optional<Path> resolve(String key) {
		if (key == null) {
			return Optional.empty();
		}
		var m = KEY.matcher(key);
		if (!m.matches()) {
			return Optional.empty();
		}
		Path path = root.resolve(m.group(1)).resolve(m.group(2)).normalize();
		return path.startsWith(root) ? Optional.of(path) : Optional.empty();
	}
}
