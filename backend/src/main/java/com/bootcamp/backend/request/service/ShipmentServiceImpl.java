package com.bootcamp.backend.request.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;

import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.report.service.SanctionService;
import com.bootcamp.backend.common.policy.PolicyVersions;
import com.bootcamp.backend.common.response.PageResponse;
import com.bootcamp.backend.history.service.StatusHistoryService;
import com.bootcamp.backend.recurring.service.RecurringOfferService;
import com.bootcamp.backend.request.dto.DashboardSummary;
import com.bootcamp.backend.request.dto.EstimateRequest;
import com.bootcamp.backend.request.dto.ShipmentCargoItemRequest;
import com.bootcamp.backend.request.dto.ShipmentCreateRequest;
import com.bootcamp.backend.request.dto.ShipmentCreateResponse;
import com.bootcamp.backend.request.dto.ShipmentDetailResponse;
import com.bootcamp.backend.request.dto.ShipmentListItem;
import com.bootcamp.backend.request.entity.PackagingType;
import com.bootcamp.backend.request.entity.RequestChannel;
import com.bootcamp.backend.request.entity.RequestType;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentCargoItem;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.entity.StopType;
import com.bootcamp.backend.request.entity.TripType;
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

	static final String NEEDS_REVERIFY = "이름이나 연락처가 바뀌어 본인인증을 다시 해야 운송 요청을 등록할 수 있습니다.";

	private final ShipmentRepository shipmentRepository;
	private final ShipmentStopRepository shipmentStopRepository;
	private final ShipmentCargoItemRepository shipmentCargoItemRepository;
	private final ShipmentAssignmentRepository assignmentRepository;
	private final UserRepository userRepository;
	private final CompanyMemberRepository companyMemberRepository;
	private final StatusHistoryService statusHistoryService;
	private final RecurringOfferService recurringOfferService;
	private final RoadRouteService roadRoutes;
    private final SavedRequestRouteService savedRoutes;
    private final RegistrationTransactions registrationTransactions;
    private final RegistrationQuoteService quotes;
	private final SanctionService sanctionService;

	@Override
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	public FeeCalculator.Breakdown estimate(EstimateRequest req) {
        // Public calculator: numeric input only. Never spend routing API quota here.
		return FeeCalculator.breakdown(req.getDistanceKm(), req.getRequiredTonnage(), req.getRequiredVehicleType(),
				req.getCargoTemperature(), req.isFragile(), req.getTripType(), req.getStopCount(), req.isUrgent());
	}

	/**
	 * 기존 서비스 호출과의 호환용입니다. 등록 결과 중 첫 요청 ID를 반환합니다.
	 */
	@Override
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	public Long create(Long userId, ShipmentCreateRequest req) {
		return createWithResult(userId, req).shipmentId();
	}

	/** API 조회 동안 DB 연결을 보유하지 않고, 모든 차량의 저장만 한 트랜잭션으로 묶습니다. */
	@Override
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	public ShipmentCreateResponse createWithResult(Long userId, ShipmentCreateRequest req) {
		boolean roundTrip = req.getTripType() == TripType.ROUND_TRIP;
		if (roundTrip && req.getCargoItems().isEmpty()) {
			throw BusinessException.badRequest("왕복 운송은 화물별 상·하차 계획을 입력해 주세요.");
		}
		if (req.getDeliveryAt() != null && (req.getDeliveryAt().isBefore(req.getPickupAt())
				|| (req.getDeliveryDueAt() != null && req.getDeliveryAt().isAfter(req.getDeliveryDueAt())))) {
			throw BusinessException.badRequest("납품 예정 시각은 상차 이후, 운송 완료 기한 이내여야 합니다.");
		}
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
		
		
		registrationTransactions.read(() -> {
            requireRegistrationPermission(userId, req.getSourceShipmentId());
            return null;
        });

        if (req.getQuoteId() != null) {
            var confirmed = quotes.reserve(userId, req);
            boolean success = false;
            try {
                var result = registrationTransactions.write(() -> {
                    requireRegistrationPermission(userId, req.getSourceShipmentId());
                    return persistRegistration(userId, req, confirmed.route(), confirmed.fee().total());
                });
                success = true;
                return result;
            } finally {
                quotes.finish(req.getQuoteId(), success);
            }
        }

        var addresses = new ArrayList<String>();
        addresses.add(req.getPickupAddress());
        req.getStops().forEach(stop -> addresses.add(stop.address()));
        addresses.add(req.getDeliveryAddress());
        var confirmedRoute = req.getSourceShipmentId() == null
            ? roadRoutes.fromAddresses(addresses, roundTrip)
            : savedRoutes.resolve(userId, req.getSourceShipmentId(), addresses, roundTrip);

        return registrationTransactions.write(() -> {
            // API 호출 중 변경된 권한·인증·소유권을 저장 직전에 재검사합니다.
            requireRegistrationPermission(userId, req.getSourceShipmentId());
            return persistRegistration(userId, req, confirmedRoute, null);
        });
    }

    private void requireRegistrationPermission(Long userId, Long sourceId) {
        User sender = userRepository.getReferenceById(userId);
        Company company = companyMemberRepository.findFirstByUser_UserIdAndStatus(userId, MemberStatus.ACTIVE)
            .map(m -> m.getCompany()).orElse(null);
        if (company != null && company.isApproved() && !sender.isPhoneVerified())
            throw BusinessException.forbidden(NEEDS_REVERIFY);
        if (!(company != null ? company.isApproved() : sender.isPhoneVerified()))
            throw BusinessException.forbidden("인증을 완료해야 운송 요청을 등록할 수 있습니다.");
        // 일시 정지 중이면 새 요청을 못 올림 (3차 C1). 이미 올린 요청 · 하던 운송은 그대로
        // 카카오 조회 전(읽기)과 저장 직전(쓰기) 두 번 다 이 메서드를 지나므로 여기서 확인
        sanctionService.requireNotSuspended(userId, "새 운송 요청을 등록할");
        if (sourceId != null) {
            Shipment source = shipmentRepository.findById(sourceId)
                .orElseThrow(() -> BusinessException.notFound("원본 요청을 찾을 수 없습니다."));
            if (!source.isOwnedBy(userId)) throw BusinessException.forbidden("내 요청만 다시 요청할 수 있습니다.");
        }
    }

    private ShipmentCreateResponse persistRegistration(Long userId, ShipmentCreateRequest req,
            RoadRouteService.AddressRoute confirmedRoute, Integer quotedFare) {
        User sender = userRepository.getReferenceById(userId);
		Company company = companyMemberRepository.findFirstByUser_UserIdAndStatus(userId, MemberStatus.ACTIVE)
				.map(m -> m.getCompany())
				.orElse(null);

		// 인증 잠금: 회사 화주 = 회사 사업자 인증 + 본인인증 유지, 개인 화주(소속 회사 없음) = 본인인증
		// 회사가 승인된 뒤 이름 · 연락처를 바꾸면 본인인증만 풀림(P1-7) → 다시 할 때까지 등록 불가
		if (company != null && company.isApproved() && !sender.isPhoneVerified()) {
			throw BusinessException.forbidden(NEEDS_REVERIFY);
		}
		boolean verified = company != null ? company.isApproved() : sender.isPhoneVerified();
		if (!verified) {
			throw BusinessException.forbidden("인증을 완료해야 운송 요청을 등록할 수 있습니다.");
		}

        var confirmedDistance = confirmedRoute.km();
		// stopCount는 실제 사용자 경유지 수이며 납품지·복귀지는 포함하지 않습니다.
		int fare = quotedFare != null ? quotedFare : FeeCalculator.calculate(confirmedDistance, req.getRequiredTonnage(), req.getRequiredVehicleType(),
				req.getCargoTemperature(), req.isFragile(), req.getTripType(), req.getStops().size(), req.isUrgent());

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

		List<CargoPlan> plans = distributeCargo(req, cargoPlan);
		UUID groupId = req.getVehicleCount() > 1 ? UUID.randomUUID() : null;
		var shipmentIds = new ArrayList<Long>();
		for (int index = 0; index < plans.size(); index++) {
			Shipment shipment = saveVehicleRequest(req, sender, company, fare, groupId, plans.get(index), index, confirmedRoute);
			statusHistoryService.recordShipment(shipment, null, userId, null);
			shipmentIds.add(shipment.getShipmentId());
		}
		return new ShipmentCreateResponse(shipmentIds.getFirst(), groupId, shipmentIds.size(), List.copyOf(shipmentIds));
	}

	/** 공통 주소·조건은 유지하고 화물·최대 적재량은 차량별 값으로 저장합니다. 운임은 기존 공식의 1대분입니다. */
	private Shipment saveVehicleRequest(ShipmentCreateRequest req, User sender, Company company, int fare,
			UUID groupId, CargoPlan cargoPlan, int vehicleIndex, RoadRouteService.AddressRoute confirmedRoute) {
		Shipment shipment = Shipment.builder()
				.tripType(req.getTripType())
				.groupId(groupId)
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
				.pickupLat(BigDecimal.valueOf(confirmedRoute.points().getFirst().lat()))
				.pickupLng(BigDecimal.valueOf(confirmedRoute.points().getFirst().lng()))
				.pickupAddress(req.getPickupAddress().trim())
				.pickupDetailAddress(blankToNull(req.getPickupDetailAddress()))
				.pickupContactName(req.getPickupContactName().trim())
				.pickupContactPhone(req.getPickupContactPhone().trim())
				.pickupMemo(blankToNull(req.getPickupMemo()))
				.deliveryLocationId(req.getDeliveryLocationId())
				.deliveryZonecode(req.getDeliveryZonecode().trim())
				.deliverySido(req.getDeliverySido().trim())
				.deliverySigungu(req.getDeliverySigungu().trim())
				.deliveryLat(BigDecimal.valueOf(confirmedRoute.points().getLast().lat()))
				.deliveryLng(BigDecimal.valueOf(confirmedRoute.points().getLast().lng()))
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
				.cargoVolumeM3(req.getCargoVolumeM3() == null ? null
						: proportional(req.getCargoVolumeM3(), vehicleIndex + 1, req.getVehicleCount())
							.subtract(proportional(req.getCargoVolumeM3(), vehicleIndex, req.getVehicleCount())))
				.cargoTemperature(req.getCargoTemperature())
				.fragile(req.isFragile())
				.nonStackable(req.isNonStackable())
				.keepDry(req.isKeepDry())
				.excludedCargoConfirmedAt(LocalDateTime.now())
				.excludedCargoNoticeVersion(PolicyVersions.EXCLUDED_CARGO)
				.requiredVehicleType(req.getRequiredVehicleType())
				.requiredTonnage(req.getRequiredTonnage())
				.distanceKm(confirmedRoute.km())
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
		
		// 입력 순번→차량별 경유지 ID를 연결합니다. 배분된 작업이 없는 경유지는 이 차량에서 제외합니다.
		// 거리·운임은 입력 공통 경로 기준을 유지하며 경로 최적화는 하지 않습니다.
		// 납품지·복귀지는 경유지 참조가 null이며 각각 별도 순번을 가집니다.
		ShipmentStop[] savedStops = new ShipmentStop[req.getStops().size() + 3];
		int seq = 1;
		for (int index = 0; index < req.getStops().size(); index++) {
		    ShipmentStopRequest stop = req.getStops().get(index);
		    StopType type = cargoPlan == null ? stop.stopType() : cargoPlan.stopTypes().get(index);
		    if (type == null) continue;
		    savedStops[index + 1] = shipmentStopRepository.save(ShipmentStop.builder()
		            .shipment(shipment)
		            .seq(seq)
		            .stopType(type)
		            .address(stop.address().trim())
		            .detailAddress(blankToNull(stop.detailAddress()))
		            .zonecode(stop.zonecode().trim())
		            .sido(stop.sido().trim())
		            .sigungu(stop.sigungu().trim())
		            .lat(BigDecimal.valueOf(confirmedRoute.points().get(index + 1).lat()))
		            .lng(BigDecimal.valueOf(confirmedRoute.points().get(index + 1).lng()))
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
						.returnsToOrigin(row.deliverySeq() == req.getStops().size() + 2)
						.createdAt(createdAt)
						.build());
			}
		}
		return shipment;
	}

	private record CargoRow(String name, int pickupSeq, int deliverySeq, int quantity, BigDecimal weightKg) {}

	private record CargoPlan(List<CargoRow> rows, PackagingType unit, int quantity, BigDecimal weightKg,
			BigDecimal maxOnboardKg, List<StopType> stopTypes) {}

	private static CargoPlan planCargo(ShipmentCreateRequest req) {
		int finalSeq = req.getStops().size() + 1;
		boolean roundTrip = req.getTripType() == TripType.ROUND_TRIP;
		int endSeq = finalSeq + (roundTrip ? 1 : 0);
		PackagingType unit = req.getCargoItems().getFirst().quantityUnit();
		var rows = new ArrayList<CargoRow>();
		long totalQuantity = 0;
		BigDecimal totalWeight = BigDecimal.ZERO;

		for (ShipmentCargoItemRequest item : req.getCargoItems()) {
			if (item.quantityUnit() != unit) {
				throw BusinessException.badRequest("한 운송 요청의 포장 단위는 같아야 합니다.");
			}
			if (item.pickupSeq() >= endSeq) {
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
				if (seq > endSeq || (!roundTrip && seq == finalSeq) || seq <= previousSeq) {
					throw BusinessException.badRequest("화물의 하차 지점 또는 순서를 확인해 주세요.");
				}
				if (roundTrip && item.pickupSeq() == 0 && seq == endSeq) {
					throw BusinessException.badRequest("출발지에서 실은 납품 화물은 복귀 전에 모두 내려야 합니다.");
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
				// C에서 실은 품목은 A로 복귀. 다른 상차품의 나머지는 C에서 하차합니다.
				int destination = item.pickupSeq() == finalSeq ? endSeq : finalSeq;
				rows.add(cargoRow(item, destination, item.quantity() - allocated, item.weightKg().subtract(allocatedWeight)));
			}
		}

		return summarizeCargo(req, rows, unit, req.getVehicleCount() == 1, true);
	}

	/**
	 * 전체 포장 수량을 차량에 균등 배분합니다(50개/3대 → 17·17·16개).
	 * 하차 지점별 수량을 순환 배분하며 남는 수량은 직전 배분 다음 차량부터 나눕니다.
	 * 무게는 누적 비율의 차이로 계산하여 반올림 후에도 전체·하차 지점별 총무게를 보존합니다.
	 * 나중에 직접 지정 배분을 지원할 때 이 메서드의 차량별 계획 생성 부분을 교체하면 됩니다.
	 */
	private static List<CargoPlan> distributeCargo(ShipmentCreateRequest req, CargoPlan total) {
		int count = req.getVehicleCount();
		if (count == 1) return java.util.Collections.singletonList(total);
		if (total == null) {
			if (!req.getStops().isEmpty()) {
				throw BusinessException.badRequest("여러 대 경유 요청은 화물별 상·하차 계획을 입력해 주세요.");
			}
			// 화물 요약만 보내는 기존 직행 API도 동일한 총량 배분으로 지원합니다.
			total = summarizeCargo(req, List.of(new CargoRow(req.getCargoType().getLabel(), 0, 1,
					req.getCargoQuantity(), req.getCargoWeightKg())), req.getCargoPackagingType(), false, true);
		}
		if (total.quantity() < count) {
			throw BusinessException.badRequest("모집 기사 수는 전체 포장 수량을 넘을 수 없습니다.");
		}
		List<List<CargoRow>> allocations = new ArrayList<>();
		for (int index = 0; index < count; index++) allocations.add(new ArrayList<>());
		int nextVehicle = 0;
		for (CargoRow row : total.rows()) {
			int allocated = 0;
			BigDecimal allocatedWeight = BigDecimal.ZERO;
			for (int offset = 0; offset < count; offset++) {
				int quantity = row.quantity() / count + (offset < row.quantity() % count ? 1 : 0);
				if (quantity == 0) continue;
				allocated += quantity;
				BigDecimal cumulative = proportional(row.weightKg(), allocated, row.quantity());
				BigDecimal weight = cumulative.subtract(allocatedWeight);
				if (weight.signum() <= 0) {
					throw BusinessException.badRequest("배분한 화물 무게는 0.01kg 이상이어야 합니다. 모집 수를 조정해 주세요.");
				}
				allocations.get((nextVehicle + offset) % count).add(new CargoRow(
						row.name(), row.pickupSeq(), row.deliverySeq(), quantity, weight));
				allocatedWeight = cumulative;
			}
			nextVehicle = (nextVehicle + row.quantity() % count) % count;
		}
		PackagingType unit = total.unit();
		return allocations.stream().map(rows -> summarizeCargo(req, rows, unit, true, false)).toList();
	}

	private static BigDecimal proportional(BigDecimal total, int part, int quantity) {
		return total.multiply(BigDecimal.valueOf(part)).divide(BigDecimal.valueOf(quantity), 2, RoundingMode.HALF_UP);
	}

	/** 총 요청에서는 모든 경유지의 작업을 확인하고, 배분 후에는 차량별 적재 한도를 확인합니다. */
	private static CargoPlan summarizeCargo(ShipmentCreateRequest req, List<CargoRow> rows, PackagingType unit,
			boolean checkCapacity, boolean requireStopWork) {
		int finalSeq = req.getStops().size() + 1;
		int endSeq = finalSeq + (req.getTripType() == TripType.ROUND_TRIP ? 1 : 0);
		int totalQuantity = rows.stream().mapToInt(CargoRow::quantity).sum();
		BigDecimal totalWeight = rows.stream().map(CargoRow::weightKg).reduce(BigDecimal.ZERO, BigDecimal::add);
		var stopTypes = new ArrayList<StopType>();
		BigDecimal maxOnboard = BigDecimal.ZERO;
		for (int seq = 0; seq < endSeq; seq++) {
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
			if (seq > 0 && seq < finalSeq) {
				if (requireStopWork && !loads && !unloads) {
					throw BusinessException.badRequest("경유지 " + seq + "에 상·하차 화물을 지정해 주세요.");
				}
				stopTypes.add(loads && unloads ? StopType.BOTH : loads ? StopType.PICKUP : unloads ? StopType.DROPOFF : null);
			}
		}
		if (checkCapacity && maxOnboard.compareTo(req.getRequiredTonnage().movePointRight(3)) > 0) {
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

		// 동일 묶음이라도 차량별 작업 경유지는 다를 수 있으므로 각 요청 ID 기준으로 집계합니다.
		Map<Long, Long> stopCounts = ids.isEmpty() ? Map.of()
				: shipmentStopRepository.countByShipmentIds(ids).stream().collect(Collectors.toMap(
						ShipmentStopRepository.StopCount::getShipmentId, ShipmentStopRepository.StopCount::getStopCount));
		return PageResponse.of(result, s -> ShipmentListItem.of(s, driverNames.get(s.getShipmentId()),
				stopCounts.getOrDefault(s.getShipmentId(), 0L)));
	}

	@Override
	@Transactional(readOnly = true)
	public ShipmentDetailResponse getDetail(Long userId, Long shipmentId) {
		Shipment shipment = getOwnedShipment(userId, shipmentId);
		ShipmentAssignment assignment = assignmentRepository
				.findFirstByShipment_ShipmentIdAndStatusNotInOrderByShipmentAssignmentIdDesc(shipmentId,
						ShipmentAssignment.CLOSED_WITHOUT_RUN)
				.orElse(null);
		// 소유권 확인 후 이 차량의 경유지·화물과 동일 화주의 묶음을 조회합니다.
		List<Shipment> group = shipment.getGroupId() == null ? List.of(shipment)
				: shipmentRepository.findByGroupIdAndSenderUser_UserIdOrderByShipmentIdAsc(shipment.getGroupId(), userId);
		// ASSIGNED에는 기사 수락 전 PENDING도 포함되므로 실제 acceptedAt이 있는 배차만 확정으로 셉니다.
		long confirmedCount = assignmentRepository.findByShipment_ShipmentIdInAndStatusNotIn(
				group.stream().map(Shipment::getShipmentId).toList(), ShipmentAssignment.CLOSED_WITHOUT_RUN)
				.stream().filter(a -> a.getAcceptedAt() != null)
				.map(a -> a.getShipment().getShipmentId()).distinct().count();
		return ShipmentDetailResponse.of(shipment, assignment,
				shipmentStopRepository.findByShipment_ShipmentIdOrderBySeqAsc(shipmentId),
				shipmentCargoItemRepository.findByShipment_ShipmentIdOrderByCargoItemIdAsc(shipmentId), group, confirmedCount);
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
		recurringOfferService.cancelPendingFor(shipmentId); // P5-4: 정기 운송 우선 기사에게 걸려 있던 제안도 같이 닫음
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
