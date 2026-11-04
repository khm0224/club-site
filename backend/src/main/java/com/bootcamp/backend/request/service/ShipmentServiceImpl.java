package com.bootcamp.backend.request.service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.entity.Dispatch;
import com.bootcamp.backend.assignment.entity.DispatchStatus;
import com.bootcamp.backend.assignment.repository.DispatchRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.request.dto.DashboardSummary;
import com.bootcamp.backend.request.dto.EstimateRequest;
import com.bootcamp.backend.request.dto.ShipmentCreateRequest;
import com.bootcamp.backend.request.dto.ShipmentDetailResponse;
import com.bootcamp.backend.request.dto.ShipmentListItem;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.MemberStatus;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.user.repository.UserRepository;

import lombok.RequiredArgsConstructor;

@Service
@Transactional
@RequiredArgsConstructor
public class ShipmentServiceImpl implements ShipmentService {

	private final ShipmentRepository shipmentRepository;
	private final DispatchRepository dispatchRepository;
	private final UserRepository userRepository;
	private final CompanyMemberRepository companyMemberRepository;

	@Override
	@Transactional(readOnly = true)
	public FeeCalculator.Breakdown estimate(EstimateRequest req) {
		return FeeCalculator.breakdown(req.getDistanceKm(), req.getRequiredTonnage(), req.getRequiredVehicleType(),
				req.getCargoType());
	}

	/** shipments INSERT (REQUESTED, 서버가 estimated_fee 계산) */
	@Override
	public Long create(Long userId, ShipmentCreateRequest req) {
		if (req.getDeliveryDueAt() != null && req.getDeliveryDueAt().isBefore(req.getPickupAt())) {
			throw BusinessException.badRequest("도착 희망 시각은 상차 희망 시각 이후여야 합니다.");
		}

		User sender = userRepository.getReferenceById(userId);
		Company company = companyMemberRepository.findFirstByUser_UserIdAndStatus(userId, MemberStatus.ACTIVE)
				.map(m -> m.getCompany())
				.orElse(null);

		// 인증 잠금 (로드맵 8단계): 회사 화주 = 회사 사업자 인증, 개인 화주(소속 회사 없음) = 본인인증
		boolean verified = company != null ? company.isApproved() : sender.isPhoneVerified();
		if (!verified) {
			throw BusinessException.forbidden("인증을 완료해야 운송 요청을 등록할 수 있습니다.");
		}

		int fee = FeeCalculator.calculate(req.getDistanceKm(), req.getRequiredTonnage(), req.getRequiredVehicleType(),
				req.getCargoType());

		Shipment shipment = Shipment.builder()
				.senderUser(sender)
				.senderCompany(company)
				.pickupAddress(req.getPickupAddress().trim())
				.deliveryAddress(req.getDeliveryAddress().trim())
				.receiverName(blankToNull(req.getReceiverName()))
				.receiverPhone(blankToNull(req.getReceiverPhone()))
				.cargoType(req.getCargoType())
				.cargoWeight(req.getCargoWeight())
				.requiredVehicleType(req.getRequiredVehicleType())
				.requiredTonnage(req.getRequiredTonnage())
				.distanceKm(req.getDistanceKm())
				.estimatedFee(fee)
				.pickupAt(req.getPickupAt())
				.deliveryDueAt(req.getDeliveryDueAt())
				.memo(blankToNull(req.getMemo()))
				.build();
		return shipmentRepository.save(shipment).getShipmentId();
	}

	@Override
	@Transactional(readOnly = true)
	public PageResponse<ShipmentListItem> getMyList(Long userId, ShipmentStatus status, int page, int size) {
		Pageable pageable = PageRequest.of(Math.max(page, 1) - 1, Math.clamp(size, 1, 50),
				Sort.by("shipmentId").descending());
		Page<Shipment> result = (status == null)
				? shipmentRepository.findBySenderUser_UserId(userId, pageable)
				: shipmentRepository.findBySenderUser_UserIdAndStatus(userId, status, pageable);

		// 현재 유효한 배차의 기사 이름을 한 번에 조회
		var ids = result.getContent().stream().map(Shipment::getShipmentId).toList();
		Map<Long, String> driverNames = ids.isEmpty() ? Map.of()
				: dispatchRepository.findByShipment_ShipmentIdInAndStatusNot(ids, DispatchStatus.CANCELED)
						.stream()
						.collect(Collectors.toMap(d -> d.getShipment().getShipmentId(),
								d -> d.getDriver().getUser().getName(), (a, b) -> b));

		return PageResponse.of(result, s -> ShipmentListItem.of(s, driverNames.get(s.getShipmentId())));
	}

	@Override
	@Transactional(readOnly = true)
	public ShipmentDetailResponse getDetail(Long userId, Long shipmentId) {
		Shipment shipment = getOwnedShipment(userId, shipmentId);
		Dispatch dispatch = dispatchRepository
				.findFirstByShipment_ShipmentIdAndStatusNotOrderByDispatchIdDesc(shipmentId, DispatchStatus.CANCELED)
				.orElse(null);
		return ShipmentDetailResponse.of(shipment, dispatch);
	}

	/** 회사 취소: REQUESTED 일 때만 → CANCELED (행은 지우지 않음) */
	@Override
	public void cancel(Long userId, Long shipmentId) {
		Shipment shipment = shipmentRepository.findByIdForUpdate(shipmentId)
				.orElseThrow(() -> BusinessException.notFound("요청을 찾을 수 없습니다."));
		if (!shipment.isOwnedBy(userId)) {
			throw BusinessException.forbidden("내 요청만 취소할 수 있습니다.");
		}
		shipment.cancelByCompany();
	}

	@Override
	@Transactional(readOnly = true)
	public DashboardSummary getSummary(Long userId) {
		LocalDateTime monthStart = LocalDate.now().withDayOfMonth(1).atStartOfDay();
		Function<ShipmentStatus, Long> count = st -> shipmentRepository.countBySenderUser_UserIdAndStatus(userId, st);
		return new DashboardSummary(
				count.apply(ShipmentStatus.REQUESTED),
				count.apply(ShipmentStatus.ASSIGNED),
				count.apply(ShipmentStatus.IN_TRANSIT),
				shipmentRepository.countBySenderUser_UserIdAndStatusAndUpdatedAtGreaterThanEqual(userId,
						ShipmentStatus.COMPLETED, monthStart),
				shipmentRepository.sumFeeSince(userId, monthStart));
	}

	private Shipment getOwnedShipment(Long userId, Long shipmentId) {
		Shipment shipment = shipmentRepository.findById(shipmentId)
				.orElseThrow(() -> BusinessException.notFound("요청을 찾을 수 없습니다."));
		if (!shipment.isOwnedBy(userId)) {
			throw BusinessException.forbidden("내 요청만 볼 수 있습니다.");
		}
		return shipment;
	}

	private static String blankToNull(String s) {
		return (s == null || s.isBlank()) ? null : s.trim();
	}
}
