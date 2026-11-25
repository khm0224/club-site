package com.bootcamp.backend.user.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.user.dto.BlockRequest;
import com.bootcamp.backend.user.dto.BlockResponse;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.entity.UserBlock;
import com.bootcamp.backend.user.repository.UserBlockRepository;
import com.bootcamp.backend.user.repository.UserRepository;

import lombok.RequiredArgsConstructor;

/**
 * 차단 (2차_내용 P6-4, 수정_단순 4-2 B5). 사람 단위 (회사 전체 차단은 범위 밖).
 * 차단은 "서로" 적용: 누가 차단했든 두 사람 사이의 요청 · 지원이 서로 안 보임 → isBlockedBetween
 * 다른 파트(P3 목록 · 상세 · 지원 · 선정)는 isBlockedBetween 만 쓰면 됨.
 * 목록 쿼리는 쪽 나누기 때문에 Java 로 거르지 않고 쿼리 안에서 거름 (ShipmentRepository.findOpenRepresentatives)
 */
@Service
@Transactional
@RequiredArgsConstructor
public class UserBlockService {

	static final String SELF = "자기 자신은 차단할 수 없습니다.";
	static final String USER_NOT_FOUND = "회원을 찾을 수 없습니다.";
	static final String ALREADY = "이미 차단한 회원입니다.";
	static final String NOT_BLOCKED = "차단한 회원이 아닙니다.";

	private final UserBlockRepository userBlockRepository;
	private final UserRepository userRepository;
	private final Clock clock;

	/**
	 * 차단하기. 자기 자신 400, 없는 회원 404, 이미 차단 중 409 (동시에 두 번 눌러 ux_user_block_active 에 걸려도 409).
	 * 나와 운송으로 엮인 적 없는 회원도 없는 회원과 같은 404 (REPORT 14): 아무 번호나 넣어 실명을 알아내지 못하게
	 */
	public BlockResponse block(Long blockerUserId, BlockRequest req) {
		Long targetId = req.userId();
		if (blockerUserId.equals(targetId)) {
			throw BusinessException.badRequest(SELF);
		}
		User target = userRepository.findById(targetId)
				.filter(u -> userBlockRepository.existsShipmentBetween(blockerUserId, targetId))
				.orElseThrow(() -> BusinessException.notFound(USER_NOT_FOUND));
		if (userBlockRepository.findByBlockerUser_UserIdAndBlockedUser_UserIdAndReleasedAtIsNull(blockerUserId,
				targetId).isPresent()) {
			throw BusinessException.conflict(ALREADY);
		}
		String reason = req.reason() == null || req.reason().isBlank() ? null : req.reason().trim();
		UserBlock saved = userBlockRepository.save(UserBlock.of(userRepository.getReferenceById(blockerUserId),
				target, reason, LocalDateTime.now(clock)));
		return BlockResponse.from(saved);
	}

	/** 차단 풀기. 차단 중이 아니면 404 */
	public void release(Long blockerUserId, Long blockedUserId) {
		UserBlock block = userBlockRepository
				.findByBlockerUser_UserIdAndBlockedUser_UserIdAndReleasedAtIsNull(blockerUserId, blockedUserId)
				.orElseThrow(() -> BusinessException.notFound(NOT_BLOCKED));
		block.release(LocalDateTime.now(clock));
	}

	/** 내가 차단 중인 회원 목록 (최근순) */
	@Transactional(readOnly = true)
	public List<BlockResponse> getMine(Long blockerUserId) {
		return userBlockRepository.findByBlockerUser_UserIdAndReleasedAtIsNullOrderByCreatedAtDescBlockIdDesc(
				blockerUserId).stream().map(BlockResponse::from).toList();
	}

	/** P3 가 쓰는 필터: 두 사람 사이에 진행 중 차단이 있으면 true (방향 상관없음). 한쪽이 null 이면 false */
	@Transactional(readOnly = true)
	public boolean isBlockedBetween(Long userA, Long userB) {
		if (userA == null || userB == null || userA.equals(userB)) {
			return false;
		}
		return userBlockRepository.existsActiveBetween(userA, userB);
	}
}
