package com.bootcamp.backend.file;

import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.repository.DriverRepository;

import lombok.RequiredArgsConstructor;

/**
 * 기사 프로필 사진 (3차 A1, 02_보안 SD1). 기사 본인만 1장.
 * - 올리기: 서버가 검사하고 새로 그려(ProfileImageProcessor) 무작위 이름으로 저장. 옛 파일은 DB 저장이 성공한 뒤에 지움
 * - 주소: /api/files/profile/{무작위 값}. 기사 번호가 아니라 추측할 수 없는 값이라 번호를 올려 가며 사진을 모을 수 없음.
 *   새로 올리면 값이 바뀌어 옛 주소는 404 (캐시된 옛 사진이 남지 않음)
 * - 파일 지우기가 실패해도 DB 작업(교체 · 삭제 · 탈퇴)은 그대로 둠 (파일 저장소 장애가 본 기능을 막으면 안 됨). 남은 파일은 로그에 남김
 * - 새 파일을 저장한 뒤 DB 쪽이 실패해 되돌려지면 방금 저장한 파일을 지움
 */
@Service
@RequiredArgsConstructor
public class ProfileImageService {

	private static final Logger log = LoggerFactory.getLogger(ProfileImageService.class);
	private static final String PREFIX = "profile/";
	private static final String SUFFIX = ".jpg";
	/** 주소에 오는 값: 소문자 UUID 하나 (그 밖의 글자는 파일로 연결하지 않음) */
	private static final Pattern ID = Pattern.compile("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");

	public static final String URL_PREFIX = "/api/files/profile/";

	private final DriverRepository driverRepository;
	private final FileStorage storage;

	/** 내려 줄 파일 (형식은 서버가 저장한 값으로 고정) */
	public record StoredImage(byte[] bytes, String contentType) {
	}

	/** 올리기 → 새 사진 주소 */
	@Transactional
	public String upload(Long userId, byte[] original) {
		Driver driver = driverRepository.findByUserIdForUpdate(userId)
				.orElseThrow(() -> BusinessException.forbidden("기사 회원만 사진을 올릴 수 있습니다."));
		byte[] jpeg = ProfileImageProcessor.process(original);

		String key = PREFIX + UUID.randomUUID() + SUFFIX;
		storage.save(key, jpeg);
		String old = driver.getProfileImagePath();
		driver.changeProfileImage(key);

		afterCompletion(committed -> {
			if (committed) {
				deleteQuietly(old); // DB 저장이 성공한 뒤에 옛 파일을 지움
			} else {
				deleteQuietly(key); // 되돌려졌으면 방금 저장한 파일을 치움
			}
		});
		return urlOf(key);
	}

	/** 사진 지우기 → 첫 글자 동그라미로 돌아감 */
	@Transactional
	public void remove(Long userId) {
		Driver driver = driverRepository.findByUserIdForUpdate(userId)
				.orElseThrow(() -> BusinessException.forbidden("기사 회원만 사진을 지울 수 있습니다."));
		dropFrom(driver);
	}

	/** 탈퇴 · 지우기 공통: 칸을 비우고, DB 저장이 성공한 뒤 파일을 지움 */
	@Transactional
	public void dropFrom(Driver driver) {
		String old = driver.getProfileImagePath();
		if (old == null) {
			return;
		}
		driver.clearProfileImage();
		afterCompletion(committed -> {
			if (committed) {
				deleteQuietly(old);
			}
		});
	}

	/** 주소의 값으로 사진 찾기. 형식이 UUID 가 아니거나, 그 값을 가진 기사가 없거나, 파일이 없으면 비어 있음 (모두 같은 404) */
	@Transactional(readOnly = true)
	public Optional<StoredImage> find(String imageId) {
		if (imageId == null || !ID.matcher(imageId).matches()) {
			return Optional.empty();
		}
		String key = PREFIX + imageId + SUFFIX;
		return driverRepository.findByProfileImagePath(key).flatMap(d -> storage.read(key))
				.map(bytes -> new StoredImage(bytes, "image/jpeg"));
	}

	/** 저장 식별자 → 화면에 주는 주소 (없으면 null) */
	public static String urlOf(String storageKey) {
		if (storageKey == null || !storageKey.startsWith(PREFIX) || !storageKey.endsWith(SUFFIX)) {
			return null;
		}
		return URL_PREFIX + storageKey.substring(PREFIX.length(), storageKey.length() - SUFFIX.length());
	}

	private void deleteQuietly(String key) {
		if (key == null) {
			return;
		}
		try {
			storage.delete(key);
		} catch (RuntimeException e) {
			log.warn("프로필 사진 파일을 지우지 못했습니다 (남은 파일은 나중에 정리): {}", key, e);
		}
	}

	/** 트랜잭션이 끝난 뒤(true = 저장됨, false = 되돌려짐)에 할 일. 트랜잭션이 없으면 바로 */
	private static void afterCompletion(java.util.function.Consumer<Boolean> action) {
		if (!TransactionSynchronizationManager.isSynchronizationActive()) {
			action.accept(true);
			return;
		}
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCompletion(int status) {
				action.accept(status == STATUS_COMMITTED);
			}
		});
	}
}
