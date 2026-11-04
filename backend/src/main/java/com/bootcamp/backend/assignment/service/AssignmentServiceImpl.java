package com.bootcamp.backend.assignment.service;

import java.util.EnumSet;
import java.util.List;
import java.util.function.Consumer;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.DispatchResponse;
import com.bootcamp.backend.assignment.entity.Dispatch;
import com.bootcamp.backend.assignment.entity.DispatchStatus;
import com.bootcamp.backend.assignment.repository.DispatchRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.user.entity.Driver;
import com.bootcamp.backend.user.repository.DriverRepository;

import lombok.RequiredArgsConstructor;

@Service
@Transactional
@RequiredArgsConstructor
public class AssignmentServiceImpl implements AssignmentService {

	private static final EnumSet<DispatchStatus> ACTIVE =
			EnumSet.of(DispatchStatus.ASSIGNED, DispatchStatus.DEPARTED, DispatchStatus.PICKED_UP);

	private final DispatchRepository dispatchRepository;
	private final DriverRepository driverRepository;

	@Override
	@Transactional(readOnly = true)
	public PageResponse<DispatchResponse> getMyDispatches(Long userId, String filter, int page, int size) {
		Long driverId = getDriver(userId).getDriverId();
		Pageable pageable = PageRequest.of(Math.max(page, 1) - 1, Math.clamp(size, 1, 50),
				Sort.by("dispatchId").descending());

		var result = switch (filter == null ? "ALL" : filter.toUpperCase()) {
			case "ACTIVE" -> dispatchRepository.findByDriver_DriverIdAndStatusIn(driverId, ACTIVE, pageable);
			case "COMPLETED" -> dispatchRepository.findByDriver_DriverIdAndStatusIn(driverId,
					EnumSet.of(DispatchStatus.COMPLETED), pageable);
			case "CANCELED" -> dispatchRepository.findByDriver_DriverIdAndStatusIn(driverId,
					EnumSet.of(DispatchStatus.CANCELED), pageable);
			default -> dispatchRepository.findByDriver_DriverId(driverId, pageable);
		};
		return PageResponse.of(result, DispatchResponse::from);
	}

	@Override
	@Transactional(readOnly = true)
	public List<DispatchResponse> getCurrent(Long userId) {
		Long driverId = getDriver(userId).getDriverId();
		return dispatchRepository.findByDriver_DriverIdAndStatusInOrderByAcceptedAtAsc(driverId, ACTIVE).stream()
				.map(DispatchResponse::from)
				.toList();
	}

	@Override
	@Transactional(readOnly = true)
	public DispatchResponse getDetail(Long userId, Long dispatchId) {
		return DispatchResponse.from(getMyDispatch(userId, dispatchId));
	}

	@Override
	public DispatchResponse depart(Long userId, Long dispatchId) {
		return change(userId, dispatchId, Dispatch::depart);
	}

	@Override
	public DispatchResponse pickUp(Long userId, Long dispatchId) {
		return change(userId, dispatchId, Dispatch::pickUp);
	}

	@Override
	public DispatchResponse complete(Long userId, Long dispatchId) {
		return change(userId, dispatchId, Dispatch::complete);
	}

	@Override
	public DispatchResponse cancel(Long userId, Long dispatchId) {
		return change(userId, dispatchId, Dispatch::cancel);
	}

	/** 상태 변경은 Dispatch 엔티티 메서드가 현재 상태를 확인하고, shipments 상태도 같이 바꿉니다. */
	private DispatchResponse change(Long userId, Long dispatchId, Consumer<Dispatch> action) {
		Dispatch dispatch = getMyDispatch(userId, dispatchId);
		action.accept(dispatch);
		return DispatchResponse.from(dispatch);
	}

	private Dispatch getMyDispatch(Long userId, Long dispatchId) {
		Dispatch dispatch = dispatchRepository.findWithAllByDispatchId(dispatchId)
				.orElseThrow(() -> BusinessException.notFound("배차 정보를 찾을 수 없습니다."));
		if (!dispatch.isDrivenBy(userId)) {
			throw BusinessException.forbidden("내 운송만 처리할 수 있습니다.");
		}
		return dispatch;
	}

	private Driver getDriver(Long userId) {
		return driverRepository.findByUser_UserId(userId)
				.orElseThrow(() -> BusinessException.forbidden("기사 회원만 이용할 수 있습니다."));
	}
}
