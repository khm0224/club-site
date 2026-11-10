package com.bootcamp.backend.request.service;

import java.math.BigDecimal;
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

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.common.policy.PolicyVersions;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.history.service.StatusHistoryService;
import com.bootcamp.backend.request.dto.DashboardSummary;
import com.bootcamp.backend.request.dto.EstimateRequest;
import com.bootcamp.backend.request.dto.ShipmentCreateRequest;
import com.bootcamp.backend.request.dto.ShipmentDetailResponse;
import com.bootcamp.backend.request.dto.ShipmentListItem;
import com.bootcamp.backend.request.entity.RequestChannel;
import com.bootcamp.backend.request.entity.RequestType;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.user.entity.Company;
import com.bootcamp.backend.user.entity.MemberStatus;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.CompanyMemberRepository;
import com.bootcamp.backend.user.repository.UserRepository;
import com.bootcamp.backend.request.dto.ShipmentStopRequest;
import com.bootcamp.backend.request.entity.ShipmentStop;
import com.bootcamp.backend.request.repository.ShipmentStopRepository;


import lombok.RequiredArgsConstructor;

@Service
@Transactional
@RequiredArgsConstructor
public class ShipmentServiceImpl implements ShipmentService {

	private final ShipmentRepository shipmentRepository;
	private final ShipmentStopRepository shipmentStopRepository;
	private final ShipmentAssignmentRepository assignmentRepository;
	private final UserRepository userRepository;
	private final CompanyMemberRepository companyMemberRepository;
	private final StatusHistoryService statusHistoryService;

	@Override
	@Transactional(readOnly = true)
	public FeeCalculator.Breakdown estimate(EstimateRequest req) {
		return FeeCalculator.breakdown(req.getDistanceKm(), req.getRequiredTonnage(), req.getRequiredVehicleType(),
				req.getCargoTemperature(), req.isFragile());
	}

	/**
	 * shipments INSERT (REQUESTED, 서버가 estimated_fare 계산) + 이력 1행.
	 * P0: 칸을 그대로 옮겨 담기만 함. 규칙 검사(P2-2 표) · 회사 역할 확인 · 여러 대(group_id) 는 P2.
	 */
	@Override
	public Long create(Long userId, ShipmentCreateRequest req) {
		if (req.getDeliveryDueAt() != null && req.getDeliveryDueAt().isBefore(req.getPickupAt())) {
			throw BusinessException.badRequest("도착 희망 시각은 상차 희망 시각 이후여야 합니다.");
		}

		LocalDateTime previousAt = req.getPickupAt();
		
		for (ShipmentStopRequest stop : req.getStops()) {
		    LocalDateTime scheduledAt = stop.scheduledAt();

		    if (!scheduledAt.isAfter(previousAt)) {
		        throw BusinessException.badRequest(
		                "경유지 예정 시각은 직전 지점의 시각보다 늦어야 합니다.");
		    }
		    if ((req.getDeliveryAt() != null && scheduledAt.isAfter(req.getDeliveryAt()))
		            || (req.getDeliveryDueAt() != null && scheduledAt.isAfter(req.getDeliveryDueAt()))) {
		        throw BusinessException.badRequest(
		                "경유지 예정 시각은 최종 도착 예정 시각이나 기한을 넘을 수 없습니다.");
		    }

		    previousAt = scheduledAt;
		}
		
		
		User sender = userRepository.getReferenceById(userId);
		Company company = companyMemberRepository.findFirstByUser_UserIdAndStatus(userId, MemberStatus.ACTIVE)
				.map(m -> m.getCompany())
				.orElse(null);

		// 인증 잠금: 회사 화주 = 회사 사업자 인증, 개인 화주(소속 회사 없음) = 본인인증
		boolean verified = company != null ? company.isApproved() : sender.isPhoneVerified();
		if (!verified) {
			throw BusinessException.forbidden("인증을 완료해야 운송 요청을 등록할 수 있습니다.");
		}

		int fare = FeeCalculator.calculate(req.getDistanceKm(), req.getRequiredTonnage(), req.getRequiredVehicleType(),
				req.getCargoTemperature(), req.isFragile());

		Shipment shipment = Shipment.builder()
				.title(blankToNull(req.getTitle()))
				.loadType(req.getLoadType())
				.vehicleProvisionType(req.getVehicleProvisionType())
				.requestType(company == null ? RequestType.PERSONAL : RequestType.COMPANY)
				.senderUser(sender)
				.senderCompany(company)
				.createdByUser(sender)
				.requestChannel(RequestChannel.WEB)
				.pickupLocationId(req.getPickupLocationId())
				.pickupZonecode(req.getPickupZonecode().trim())
				.pickupSido(req.getPickupSido().trim())
				.pickupSigungu(req.getPickupSigungu().trim())
				.pickupLat(req.getPickupLat())
				.pickupLng(req.getPickupLng())
				.pickupAddress(req.getPickupAddress().trim())
				.pickupDetailAddress(blankToNull(req.getPickupDetailAddress()))
				.pickupContactName(req.getPickupContactName().trim())
				.pickupContactPhone(req.getPickupContactPhone().trim())
				.pickupMemo(blankToNull(req.getPickupMemo()))
				.deliveryLocationId(req.getDeliveryLocationId())
				.deliveryZonecode(req.getDeliveryZonecode().trim())
				.deliverySido(req.getDeliverySido().trim())
				.deliverySigungu(req.getDeliverySigungu().trim())
				.deliveryLat(req.getDeliveryLat())
				.deliveryLng(req.getDeliveryLng())
				.deliveryAddress(req.getDeliveryAddress().trim())
				.deliveryDetailAddress(blankToNull(req.getDeliveryDetailAddress()))
				.deliveryContactName(req.getDeliveryContactName().trim())
				.deliveryContactPhone(req.getDeliveryContactPhone().trim())
				.deliveryMemo(blankToNull(req.getDeliveryMemo()))
				.cargoType(req.getCargoType())
				.cargoDescription(blankToNull(req.getCargoDescription()))
				.cargoPackagingType(req.getCargoPackagingType())
				.cargoQuantity(req.getCargoQuantity())
				.cargoWeightKg(req.getCargoWeightKg())
				.cargoVolumeM3(req.getCargoVolumeM3())
				.cargoTemperature(req.getCargoTemperature())
				.fragile(req.isFragile())
				.nonStackable(req.isNonStackable())
				.keepDry(req.isKeepDry())
				.excludedCargoConfirmedAt(LocalDateTime.now())
				.excludedCargoNoticeVersion(PolicyVersions.EXCLUDED_CARGO)
				.requiredVehicleType(req.getRequiredVehicleType())
				.requiredTonnage(req.getRequiredTonnage())
				.distanceKm(req.getDistanceKm())
				.requiresLift(req.isRequiresLift())
				.requiresDriverLoading(req.isRequiresDriverLoading())
				.pickupAt(req.getPickupAt())
				.deliveryAt(req.getDeliveryAt())
				.deliveryDueAt(req.getDeliveryDueAt())
				.estimatedFare(BigDecimal.valueOf(fare))
				.vatIncluded(req.isVatIncluded())
				.paymentMethod(req.getPaymentMethod())
				.urgent(req.isUrgent())
				.notes(blankToNull(req.getNotes()))
				.build();
		shipmentRepository.save(shipment);
		
		// 요청 배열 순서대로 경유지 순번을 부여합니다.
		int seq = 1;
		for (ShipmentStopRequest stop : req.getStops()) {
		    shipmentStopRepository.save(ShipmentStop.builder()
		            .shipment(shipment)
		            .seq(seq++)
		            .stopType(stop.stopType())
		            .address(stop.address().trim())
		            .detailAddress(blankToNull(stop.detailAddress()))
		            .zonecode(stop.zonecode().trim())
		            .sido(stop.sido().trim())
		            .sigungu(stop.sigungu().trim())
		            .lat(stop.lat())
		            .lng(stop.lng())
		            .contactName(stop.contactName().trim())
		            .contactPhone(stop.contactPhone().trim())
		            .memo(blankToNull(stop.memo()))
		            .scheduledAt(stop.scheduledAt())
		            .build());
		}
		
		statusHistoryService.recordShipment(shipment, null, userId, null);
		return shipment.getShipmentId();
	}

	@Override
	@Transactional(readOnly = true)
	public PageResponse<ShipmentListItem> getMyList(Long userId, ShipmentStatus status, int page, int size) {
		Pageable pageable = PageRequest.of(Math.max(page, 1) - 1, Math.clamp(size, 1, 50),
				Sort.by("shipmentId").descending());
		Page<Shipment> result = (status == null)
				? shipmentRepository.findBySenderUser_UserId(userId, pageable)
				: shipmentRepository.findBySenderUser_UserIdAndStatus(userId, status, pageable);

		// 현재 배차(거절 · 취소 아닌 것)의 기사 이름을 한 번에 조회
		var ids = result.getContent().stream().map(Shipment::getShipmentId).toList();
		Map<Long, String> driverNames = ids.isEmpty() ? Map.of()
				: assignmentRepository
						.findByShipment_ShipmentIdInAndStatusNotIn(ids, ShipmentAssignment.CLOSED_WITHOUT_RUN)
						.stream()
						.collect(Collectors.toMap(a -> a.getShipment().getShipmentId(),
								a -> a.getDriver().getUser().getName(), (a, b) -> b));

		return PageResponse.of(result, s -> ShipmentListItem.of(s, driverNames.get(s.getShipmentId())));
	}

	@Override
	@Transactional(readOnly = true)
	public ShipmentDetailResponse getDetail(Long userId, Long shipmentId) {
		Shipment shipment = getOwnedShipment(userId, shipmentId);
		ShipmentAssignment assignment = assignmentRepository
				.findFirstByShipment_ShipmentIdAndStatusNotInOrderByShipmentAssignmentIdDesc(shipmentId,
						ShipmentAssignment.CLOSED_WITHOUT_RUN)
				.orElse(null);
		return ShipmentDetailResponse.of(shipment, assignment);
	}

	/** 화주 취소: REQUESTED 일 때만 → CANCELLED (행은 지우지 않음) + 이력 (사유 필수) */
	@Override
	public void cancel(Long userId, Long shipmentId, String reason) {
		Shipment shipment = shipmentRepository.findByIdForUpdate(shipmentId)
				.orElseThrow(() -> BusinessException.notFound("요청을 찾을 수 없습니다."));
		if (!shipment.isOwnedBy(userId)) {
			throw BusinessException.forbidden("내 요청만 취소할 수 있습니다.");
		}
		ShipmentStatus before = shipment.getStatus();
		shipment.cancelByRequester();
		statusHistoryService.recordShipment(shipment, before, userId, reason);
	}

	@Override
	@Transactional(readOnly = true)
	public DashboardSummary getSummary(Long userId) {
		LocalDateTime monthStart = LocalDate.now().withDayOfMonth(1).atStartOfDay();
		Function<ShipmentStatus, Long> count = st -> shipmentRepository.countBySenderUser_UserIdAndStatus(userId, st);
		return new DashboardSummary(
				count.apply(ShipmentStatus.REQUESTED),
				count.apply(ShipmentStatus.ASSIGNED),
				count.apply(ShipmentStatus.PICKED_UP),
				count.apply(ShipmentStatus.DELIVERED),
				shipmentRepository.countBySenderUser_UserIdAndStatusAndUpdatedAtGreaterThanEqual(userId,
						ShipmentStatus.COMPLETED, monthStart),
				shipmentRepository.sumFareSince(userId, monthStart));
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
