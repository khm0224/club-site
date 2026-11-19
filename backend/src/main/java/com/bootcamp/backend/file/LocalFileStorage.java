package com.bootcamp.backend.file;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 서버 폴더에 저장하는 구현 (3차 A1). 폴더는 application.properties 의 com.clubsite.upload.path (환경변수 images_path).
 * 웹으로 바로 열리는 경로가 아니라 서버가 읽어서 /api/files/… 로 내려 주는 폴더라, 주소만 알아서는 열 수 없음.
 *
 * 안전 장치: key 는 "소문자 · 숫자 · - · _ · ." 로 된 이름을 / 로 이은 것만 허용 (.. · 절대 경로 · 역슬래시 · 빈 이름 거절),
 * 그래도 한 번 더 합친 경로가 저장 폴더 안인지 확인. 저장은 임시 파일에 쓴 뒤 옮겨서 반쯤 쓴 파일이 읽히지 않게 함.
 * 주의: 팀 DB 는 공유인데 이 폴더는 각자 PC 에만 있음 → 다른 사람 PC 에서는 사진이 안 보임 (Supabase 구현으로 바꾸면 해결).
 */
@Component
public class LocalFileStorage implements FileStorage {

	private static final Pattern SAFE_KEY = Pattern.compile("^[a-z0-9_-][a-z0-9._-]*(/[a-z0-9_-][a-z0-9._-]*)*$");

	private final Path root;

	public LocalFileStorage(@Value("${com.clubsite.upload.path}") String uploadPath) {
		this.root = Path.of(uploadPath).toAbsolutePath().normalize();
	}

	@Override
	public void save(String key, byte[] bytes) {
		Path target = resolve(key);
		Path temp = null;
		try {
			Files.createDirectories(target.getParent());
			temp = Files.createTempFile(target.getParent(), ".upload-" + UUID.randomUUID(), ".tmp");
			Files.write(temp, bytes);
			Files.move(temp, target, StandardCopyOption.REPLACE_EXISTING);
		} catch (IOException e) {
			throw new UncheckedIOException("파일을 저장하지 못했습니다.", e);
		} finally {
			deleteQuietly(temp);
		}
	}

	@Override
	public Optional<byte[]> read(String key) {
		Path target = resolve(key);
		if (!Files.isRegularFile(target)) {
			return Optional.empty();
		}
		try {
			return Optional.of(Files.readAllBytes(target));
		} catch (IOException e) {
			throw new UncheckedIOException("파일을 읽지 못했습니다.", e);
		}
	}

	@Override
	public void delete(String key) {
		try {
			Files.deleteIfExists(resolve(key));
		} catch (IOException e) {
			throw new UncheckedIOException("파일을 지우지 못했습니다.", e);
		}
	}

	/** key → 저장 폴더 안의 실제 경로. 폴더 밖이면 IllegalArgumentException */
	Path resolve(String key) {
		if (key == null || !SAFE_KEY.matcher(key).matches() || key.contains("..")) {
			throw new IllegalArgumentException("올바르지 않은 파일 식별자입니다.");
		}
		Path target = root.resolve(key).normalize();
		if (!target.startsWith(root) || target.equals(root)) {
			throw new IllegalArgumentException("올바르지 않은 파일 식별자입니다.");
		}
		return target;
	}

	private static void deleteQuietly(Path p) {
		if (p != null) {
			try {
				Files.deleteIfExists(p);
			} catch (IOException ignored) {
				// 임시 파일 정리 실패는 저장 결과에 영향 없음
			}
		}
	}
}
