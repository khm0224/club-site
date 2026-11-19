package com.bootcamp.backend.user.service;

import java.io.IOException;

import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.file.FileStorage;
import com.bootcamp.backend.file.ProfileImageProcessor;
import com.bootcamp.backend.user.dto.ProfileImageResponse;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.repository.DriverRepository;

import lombok.extern.slf4j.Slf4j;

/**
 * 기사 프로필 사진 (3차 A1, 04 D-16).
 * 순서: 사진 검사 · 줄이기 → 새 파일 저장 → DB 에 새 key 저장 → (성공하면) 예전 파일 삭제.
 * - 사진 처리는 DB 연결을 잡기 전에 함 (연결 수가 적음: Hikari 2개)
 * - DB 저장이 실패하면 방금 만든 새 파일을 지움 → 주인 없는 파일이 남지 않음
 * - 예전 파일 삭제가 실패해도 사용자 요청은 성공 (로그만 남김)
 * - 같은 기사가 동시에 두 번 올려도 기사 행을 잠가서 차례로 처리
 */
@Slf4j
@Service
public class DriverProfileImageService {

	static final String CATEGORY = "profile";
	static final String DRIVER_NOT_FOUND = "기사 정보를 찾을 수 없습니다.";

	private final DriverRepository driverRepository;
	private final ProfileImageProcessor processor;
	private final FileStorage fileStorage;
	private final TransactionTemplate tx;

	public DriverProfileImageService(DriverRepository driverRepository, ProfileImageProcessor processor,
			FileStorage fileStorage, PlatformTransactionManager transactionManager) {
		this.driverRepository = driverRepository;
		this.processor = processor;
		this.fileStorage = fileStorage;
		this.tx = new TransactionTemplate(transactionManager);
	}

	public ProfileImageResponse upload(Long userId, MultipartFile file) {
		ProfileImageProcessor.Processed image = processor.process(readBytes(file));
		String newKey = fileStorage.save(CATEGORY, image.bytes(), image.extension());
		String oldKey;
		try {
			oldKey = tx.execute(status -> {
				Driver driver = findDriverForUpdate(userId);
				String old = driver.getProfileImagePath();
				driver.changeProfileImage(newKey);
				return old;
			});
		} catch (RuntimeException e) {
			deleteQuietly(newKey);
			throw e;
		}
		deleteQuietly(oldKey);
		return ProfileImageResponse.ofKey(newKey);
	}

	/** 사진 지우기. 사진이 없어도 성공 (두 번 눌러도 같은 결과) */
	public void delete(Long userId) {
		String oldKey = tx.execute(status -> {
			Driver driver = findDriverForUpdate(userId);
			String old = driver.getProfileImagePath();
			driver.changeProfileImage(null);
			return old;
		});
		deleteQuietly(oldKey);
	}

	/**
	 * 탈퇴 (WithdrawalService 트랜잭션 안에서 부름): DB 의 사진 key 를 비우고, 탈퇴가 저장된(commit) 뒤에 파일 삭제.
	 * 탈퇴가 실패해서 되돌려지면 파일도 그대로 둠 (04 D-16: DB 저장 먼저, 파일 삭제는 그 뒤)
	 */
	public void clearOnWithdrawal(Driver driver) {
		String key = driver.getProfileImagePath();
		if (key == null) {
			return;
		}
		driver.changeProfileImage(null);
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					deleteQuietly(key);
				}
			});
		} else {
			deleteQuietly(key);
		}
	}

	private Driver findDriverForUpdate(Long userId) {
		return driverRepository.findByUserIdForUpdate(userId)
				.orElseThrow(() -> BusinessException.notFound(DRIVER_NOT_FOUND));
	}

	private static byte[] readBytes(MultipartFile file) {
		if (file == null || file.isEmpty()) {
			throw BusinessException.badRequest(ProfileImageProcessor.EMPTY);
		}
		if (file.getSize() > ProfileImageProcessor.MAX_BYTES) {
			throw BusinessException.badRequest(ProfileImageProcessor.TOO_LARGE);
		}
		try {
			return file.getBytes();
		} catch (IOException e) {
			throw BusinessException.badRequest(ProfileImageProcessor.UNREADABLE);
		}
	}

	private void deleteQuietly(String key) {
		if (key == null) {
			return;
		}
		try {
			fileStorage.delete(key);
		} catch (RuntimeException e) {
			log.warn("프로필 사진 파일을 지우지 못했습니다 (요청은 성공): {}", key, e);
		}
	}
}
