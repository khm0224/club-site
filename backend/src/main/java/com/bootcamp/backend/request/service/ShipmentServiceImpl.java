package com.bootcamp.backend.request.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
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
import com.bootcamp.backend.request.dto.ShipmentCargoItemRequest;
import com.bootcamp.backend.request.dto.ShipmentCreateRequest;
import com.bootcamp.backend.request.dto.ShipmentDetailResponse;
import com.bootcamp.backend.request.dto.ShipmentListItem;
import com.bootcamp.backend.request.entity.PackagingType;
import com.bootcamp.backend.request.entity.RequestChannel;
import com.bootcamp.backend.request.entity.RequestType;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentCargoItem;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.entity.StopType;
import com.bootcamp.backend.request.repository.ShipmentCargoItemRepository;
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
	private final ShipmentCargoItemRepository shipmentCargoItemRepository;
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

		CargoPlan cargoPlan = req.getCargoItems().isEmpty() ? null : planCargo(req);
		if (cargoPlan == null) {
			// 기존 요청은 화물 요약과 경유지 작업 유형을 직접 전달합니다.
			if (req.getCargoPackagingType() == null || req.getCargoQuantity() == null) {
				throw BusinessException.badRequest("포장 형태와 수량을 입력해 주세요.");
			}
			if (req.getCargoWeightKg() == null) {
				throw BusinessException.badRequest("화물 무게를 입력해 주세요.");
			}
			if (req.getStops().stream().anyMatch(stop -> stop.stopType() == null)) {
				throw BusinessException.badRequest("경유지 작업 유형을 선택해 주세요.");
			}
		}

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
				.cargoPackagingType(cargoPlan == null ? req.getCargoPackagingType() : cargoPlan.unit())
				.cargoQuantity(cargoPlan == null ? req.getCargoQuantity() : cargoPlan.quantity())
				.cargoWeightKg(cargoPlan == null ? req.getCargoWeightKg() : cargoPlan.weightKg())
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
		// DB의 톤수 제약은 첫 INSERT에 적용되므로 저장 전에 실제 최대 적재량을 설정합니다.
		if (cargoPlan != null) {
			shipment.changeMaxOnboardWeight(cargoPlan.maxOnboardKg());
		}
		shipmentRepository.save(shipment);
		
		// 요청 배열 순서대로 경유지 순번을 부여합니다.
		ShipmentStop[] savedStops = new ShipmentStop[req.getStops().size() + 2];
		int seq = 1;
		for (ShipmentStopRequest stop : req.getStops()) {
		    savedStops[seq] = shipmentStopRepository.save(ShipmentStop.builder()
		            .shipment(shipment)
		            .seq(seq)
		            .stopType(cargoPlan == null ? stop.stopType() : cargoPlan.stopTypes().get(seq - 1))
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
		    seq++;
		}

		if (cargoPlan != null) {
			LocalDateTime createdAt = LocalDateTime.now();
			for (CargoRow row : cargoPlan.rows()) {
				// 첫 칸과 마지막 칸은 최초 상차지와 최종 하차지이므로 경유지 참조가 null입니다.
				shipmentCargoItemRepository.save(ShipmentCargoItem.builder()
						.shipment(shipment)
						.name(row.name())
						.quantityUnit(cargoPlan.unit())
						.quantity(row.quantity())
						.weightKg(row.weightKg())
						.pickupStop(savedStops[row.pickupSeq()])
						.deliveryStop(savedStops[row.deliverySeq()])
						.createdAt(createdAt)
						.build());
			}
		}
		statusHistoryService.recordShipment(shipment, null, userId, null);
		return shipment.getShipmentId();
	}

	private record CargoRow(String name, int pickupSeq, int deliverySeq, int quantity, BigDecimal weightKg) {}

	private record CargoPlan(List<CargoRow> rows, PackagingType unit, int quantity, BigDecimal weightKg,
			BigDecimal maxOnboardKg, List<StopType> stopTypes) {}

	private static CargoPlan planCargo(ShipmentCreateRequest req) {
		int finalSeq = req.getStops().size() + 1;
		PackagingType unit = req.getCargoItems().getFirst().quantityUnit();
		var rows = new ArrayList<CargoRow>();
		long totalQuantity = 0;
		BigDecimal totalWeight = BigDecimal.ZERO;

		for (ShipmentCargoItemRequest item : req.getCargoItems()) {
			if (item.quantityUnit() != unit) {
				throw BusinessException.badRequest("한 운송 요청의 포장 단위는 같아야 합니다.");
			}
			if (item.pickupSeq() >= finalSeq) {
				throw BusinessException.badRequest("화물의 상차 지점이 경로에 없습니다.");
			}
			totalQuantity += item.quantity();
			totalWeight = totalWeight.add(item.weightKg());
			if (totalQuantity > Integer.MAX_VALUE || totalWeight.compareTo(new BigDecimal("99999999.99")) > 0) {
				throw BusinessException.badRequest("전체 화물 수량 또는 무게가 저장 한도를 초과합니다.");
			}

			int allocated = 0;
			int previousSeq = item.pickupSeq();
			BigDecimal allocatedWeight = BigDecimal.ZERO;
			var unloads = item.unloads().stream()
					.sorted(Comparator.comparingInt(ShipmentCargoItemRequest.UnloadRequest::stopSeq)).toList();
			for (var unload : unloads) {
				int seq = unload.stopSeq();
				if (seq >= finalSeq || seq <= previousSeq) {
					throw BusinessException.badRequest("화물의 하차 지점 또는 순서를 확인해 주세요.");
				}
				if (unload.quantity() > item.quantity() - allocated) {
					throw BusinessException.badRequest("하차 수량이 남은 화물 수량을 초과합니다.");
				}
				allocated += unload.quantity();
				// 누적 무게의 차이로 분할해 소수점 반올림 후에도 총무게를 보존합니다.
				BigDecimal cumulativeWeight = item.weightKg().multiply(BigDecimal.valueOf(allocated))
						.divide(BigDecimal.valueOf(item.quantity()), 2, RoundingMode.HALF_UP);
				rows.add(cargoRow(item, seq, unload.quantity(), cumulativeWeight.subtract(allocatedWeight)));
				allocatedWeight = cumulativeWeight;
				previousSeq = seq;
			}
			if (allocated < item.quantity()) {
				rows.add(cargoRow(item, finalSeq, item.quantity() - allocated, item.weightKg().subtract(allocatedWeight)));
			}
		}

		var stopTypes = new ArrayList<StopType>();
		BigDecimal maxOnboard = BigDecimal.ZERO;
		for (int seq = 0; seq < finalSeq; seq++) {
			BigDecimal onboard = BigDecimal.ZERO;
			boolean loads = false;
			boolean unloads = false;
			for (CargoRow row : rows) {
				// 현재 지점에서 내린 화물은 빼고, 여기서 실은 화물은 다음 구간에 포함합니다.
				if (row.pickupSeq() <= seq && seq < row.deliverySeq()) {
					onboard = onboard.add(row.weightKg());
				}
				loads |= row.pickupSeq() == seq;
				unloads |= row.deliverySeq() == seq;
			}
			maxOnboard = maxOnboard.max(onboard);
			if (seq > 0) {
				if (!loads && !unloads) {
					throw BusinessException.badRequest("경유지 " + seq + "에 상·하차 화물을 지정해 주세요.");
				}
				stopTypes.add(loads && unloads ? StopType.BOTH : loads ? StopType.PICKUP : StopType.DROPOFF);
			}
		}
		if (maxOnboard.compareTo(req.getRequiredTonnage().movePointRight(3)) > 0) {
			throw BusinessException.badRequest("최대 동시 적재량이 요청 차량의 적재 한도를 초과합니다.");
		}
		return new CargoPlan(rows, unit, (int) totalQuantity, totalWeight, maxOnboard, stopTypes);
	}

	private static CargoRow cargoRow(ShipmentCargoItemRequest item, int deliverySeq, int quantity, BigDecimal weightKg) {
		if (weightKg.signum() <= 0) {
			throw BusinessException.badRequest("분할한 화물의 무게는 0.01kg 이상이어야 합니다.");
		}
		return new CargoRow(item.name().trim(), item.pickupSeq(), deliverySeq, quantity, weightKg);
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
