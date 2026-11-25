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
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;

import jakarta.persistence.criteria.Predicate;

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
import com.bootcamp.backend.request.entity.VehicleProvisionType;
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
import com.bootcamp.backend.request.service.CargoAllocation.CargoRow;
import com.bootcamp.backend.request.service.CargoAllocation.CargoPlan;
import static com.bootcamp.backend.request.service.CargoAllocation.planCargo;
import static com.bootcamp.backend.request.service.CargoAllocation.distributeCargo;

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
    private final com.bootcamp.backend.vehicle.service.VehicleReturnPlanner returnPlanner;
    private final com.bootcamp.backend.vehicle.service.CompanyVehicleLoanService vehicleLoans;
    private final SavedRequestRouteService savedRoutes;
    private final RegistrationTransactions registrationTransactions;
    private final RegistrationQuoteService quotes;
	private final SanctionService sanctionService;
    private final com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService vehicleReservations;
    private final DeliveryEstimateStore deliveryEstimates;

	@Override
	@Transactional(propagation = Propagation.NOT_SUPPORTED)
	public FeeCalculator.Breakdown estimate(EstimateRequest req) {
        com.bootcamp.backend.vehicle.service.VehicleRequirements.validate(req.getCargoTemperature(),req.getRequiredVehicleType());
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
        com.bootcamp.backend.vehicle.service.VehicleRequirements.validate(req.getCargoTemperature(),req.getRequiredVehicleType());
		boolean roundTrip = req.getTripType() == TripType.ROUND_TRIP;
		// DB 의 chk_shipment_pickup_lead(상차 ≥ 지금 + 1시간)와 같은 기준을 먼저 알기 쉬운 문구로 알림
		if (req.getPickupAt() != null && req.getPickupAt().isBefore(LocalDateTime.now().plusHours(1))) {
			throw BusinessException.badRequest("상차 희망 시각은 지금부터 1시간 이후로 골라 주세요.");
		}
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
            if(scheduledAt==null) continue;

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
                ScheduleTiming.apply(req,confirmed.route(),confirmed.vehicles());
                var returnPlans=returnPlanner.prepare(req,confirmed.vehicles());
                var result = registrationTransactions.write(() -> {
                    requireRegistrationPermission(userId, req.getSourceShipmentId());
                    return persistRegistration(userId, req, confirmed.route(), confirmed.vehicles(),returnPlans);
                });
                success = true;
                return result;
            } finally {
                quotes.finish(userId, req.getQuoteId(), success);
            }
        }

        var addresses = new ArrayList<String>();
        addresses.add(req.getPickupAddress());
        req.getStops().forEach(stop -> addresses.add(stop.address()));
        addresses.add(req.getDeliveryAddress());
        var confirmedRoute = req.getSourceShipmentId() == null
            ? roadRoutes.fromAddresses(addresses, roundTrip)
            : savedRoutes.resolve(userId, req.getSourceShipmentId(), addresses, roundTrip);
        var allocations = allocateForRegistration(req);
        var vehicles = quotes.planVehicles(confirmedRoute, roundTrip, allocations,
            new RegistrationQuoteService.Pricing(req.getRequiredTonnage(), req.getRequiredVehicleType(),
                req.getCargoTemperature(), req.isFragile(), req.isUrgent(), req.getVehicleCount()));

        ScheduleTiming.apply(req,confirmedRoute,vehicles);
        var returnPlans=returnPlanner.prepare(req,vehicles);
        return registrationTransactions.write(() -> {
            // API 호출 중 변경된 권한·인증·소유권을 저장 직전에 재검사합니다.
            requireRegistrationPermission(userId, req.getSourceShipmentId());
            return persistRegistration(userId, req, confirmedRoute, vehicles,returnPlans);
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
            RoadRouteService.AddressRoute confirmedRoute, List<RegistrationQuoteService.VehiclePlan> vehicles,
            Map<Integer,com.bootcamp.backend.vehicle.service.VehicleReturnPlanner.Preview> returnPlans) {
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

		List<CargoPlan> plans = allocateForRegistration(req);
        if (vehicles.size() != plans.size()) throw BusinessException.conflict("차량 계획이 변경됐어요. 견적을 다시 조회해 주세요.");
        var latestDelivery=vehicles.stream().map(v -> req.getDeliveryAt()!=null ? req.getDeliveryAt()
            : DeliveryTimeEstimator.estimate(req,v.route(),v.stopIndexes(),v.allocation())).max(Comparator.naturalOrder()).orElse(req.getDeliveryAt());
        var provided = vehicleReservations.validateAndLock(req,company,latestDelivery,returnPlans);
		UUID groupId = req.getVehicleCount() > 1 ? UUID.randomUUID() : null;
		var shipmentIds = new ArrayList<Long>();
		for (int index = 0; index < plans.size(); index++) {
            var vehicle = vehicles.get(index);
            // Older single-vehicle quotes contain pricing only; multi-vehicle quotes carry frozen allocations.
            var allocation = vehicle.allocation() == null ? plans.get(index) : vehicle.allocation();
			Shipment shipment = saveVehicleRequest(req, sender, company, vehicle.fee().total(), groupId,
				allocation, index, vehicle.route(), confirmedRoute);
			statusHistoryService.recordShipment(shipment, null, userId, null);
            var providedVehicle=provided.get(index+1);
            if(providedVehicle!=null) vehicleReservations.reserve(shipment,providedVehicle,req);
            if(returnPlans.containsKey(index+1)) {
                int number=index+1;
                var selection=req.getProvidedVehicles().stream().filter(s -> s.vehicleNumber()==number).findFirst().orElseThrow();
                vehicleLoans.save(shipment,providedVehicle,selection.returnSettings(),returnPlans.get(number));
            }
			shipmentIds.add(shipment.getShipmentId());
		}
		return new ShipmentCreateResponse(shipmentIds.getFirst(), groupId, shipmentIds.size(), List.copyOf(shipmentIds));
	}

    private static List<CargoPlan> allocateForRegistration(ShipmentCreateRequest req) {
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

		return distributeCargo(req, cargoPlan);
	}

	/** 차량별 화물·실제 경로 거리·경유 횟수로 확정한 견적을 저장합니다. */
	private Shipment saveVehicleRequest(ShipmentCreateRequest req, User sender, Company company, int fare,
			UUID groupId, CargoPlan cargoPlan, int vehicleIndex, RoadRouteService.AddressRoute confirmedRoute,
            RoadRouteService.AddressRoute originalRoute) {
        var selectedStops=new ArrayList<Integer>();
        for(int i=0;i<req.getStops().size();i++)
            if(cargoPlan==null || cargoPlan.stopTypes().get(i)!=null) selectedStops.add(i);
        var automaticDelivery=DeliveryTimeEstimator.estimate(req,confirmedRoute,selectedStops,cargoPlan);
        var delivery=req.getDeliveryAt()!=null ? req.getDeliveryAt() : automaticDelivery;
        if(req.getDeliveryDueAt()!=null && delivery.isAfter(req.getDeliveryDueAt()))
            throw BusinessException.badRequest("예상 하차 시각이 도착·복귀 기한보다 늦습니다. 예상 하차 시각이나 기한을 확인해 주세요.");
		Shipment shipment = Shipment.builder()
				.tripType(req.getTripType())
				.groupId(groupId)
				.title(blankToNull(req.getTitle()))
				.loadType(req.getLoadType())
				.vehicleProvisionType(req.getProvidedVehicles()!=null && !req.getProvidedVehicles().isEmpty()
                    ? req.getProvidedVehicles().stream().filter(s -> s.vehicleNumber()==vehicleIndex+1).findFirst()
                        .map(com.bootcamp.backend.vehicle.service.CompanyVehicleReservationService.Selection::policy).orElse(VehicleProvisionType.DRIVER_PROVIDED)
                    : req.getProvidedVehicleCount() == null ? req.getVehicleProvisionType()
                    : vehicleIndex < req.getProvidedVehicleCount() ? VehicleProvisionType.COMPANY_PROVIDED : VehicleProvisionType.DRIVER_PROVIDED)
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
				.deliveryAt(delivery)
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
		deliveryEstimates.save(shipment.getShipmentId(),automaticDelivery,req.getDeliveryAt()==null ? "AUTO" : "MANUAL");
		
		// 입력 순번→차량별 경유지 ID를 연결합니다. 배분된 작업이 없는 경유지는 이 차량에서 제외합니다.
		// 거리·운임은 차량별 경유지로 산출합니다. 방문 순서는 입력 순서를 유지합니다.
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
		            .lat(BigDecimal.valueOf(originalRoute.points().get(index + 1).lat()))
		            .lng(BigDecimal.valueOf(originalRoute.points().get(index + 1).lng()))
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


    private static BigDecimal proportional(BigDecimal total, int part, int quantity) {
        return total.multiply(BigDecimal.valueOf(part)).divide(BigDecimal.valueOf(quantity), 2, RoundingMode.HALF_UP);
    }

	@Override
	@Transactional(readOnly = true)
	public PageResponse<ShipmentListItem> getMyList(Long userId, ShipmentStatus status, int page, int size) {
		return getMyList(userId, status, null, null, null, page, size);
	}

	@Override
	@Transactional(readOnly = true)
	public PageResponse<ShipmentListItem> getMyList(Long userId, ShipmentStatus status, String keyword,
			LocalDateTime from, LocalDateTime to, int page, int size) {
		Pageable pageable = PageRequest.of(Math.max(page, 1) - 1, Math.clamp(size, 1, 50),
				Sort.by("shipmentId").descending());
		Page<Shipment> result = shipmentRepository.findAll(myListSpec(userId, status, keyword, from, to), pageable);

		// 현재 배차(거절 · 취소 아닌 것)의 기사 이름을 한 번에 조회
		var ids = result.getContent().stream().map(Shipment::getShipmentId).toList();
		var current = ids.isEmpty() ? List.<ShipmentAssignment>of()
				: assignmentRepository.findByShipment_ShipmentIdInAndStatusNotIn(ids,
						ShipmentAssignment.CLOSED_WITHOUT_RUN);
		Map<Long, String> driverNames = current.stream().collect(Collectors.toMap(a -> a.getShipment().getShipmentId(),
				a -> a.getDriver().getUser().getName(), (a, b) -> b));
		// 선정만 되고 기사님이 아직 수락 전인 요청 (목록 · 상세 모두 "배차 완료"가 아니라 "수락 대기"로 보이게)
		var pendingIds = current.stream().filter(a -> a.getAcceptedAt() == null)
				.map(a -> a.getShipment().getShipmentId()).collect(Collectors.toSet());

		// 동일 묶음이라도 차량별 작업 경유지는 다를 수 있으므로 각 요청 ID 기준으로 집계합니다.
		Map<Long, Long> stopCounts = ids.isEmpty() ? Map.of()
				: shipmentStopRepository.countByShipmentIds(ids).stream().collect(Collectors.toMap(
						ShipmentStopRepository.StopCount::getShipmentId, ShipmentStopRepository.StopCount::getStopCount));
		return PageResponse.of(result, s -> ShipmentListItem.of(s, driverNames.get(s.getShipmentId()),
				stopCounts.getOrDefault(s.getShipmentId(), 0L), pendingIds.contains(s.getShipmentId())));
	}

	/** 내 요청 + (상태) + (상차 기간) + (검색어: 요청번호 · 상·하차 주소 · 지금 배차된 기사 이름) */
	private Specification<Shipment> myListSpec(Long userId, ShipmentStatus status, String keyword, LocalDateTime from,
			LocalDateTime to) {
		String word = keyword == null ? "" : keyword.trim().toLowerCase();
		return (root, query, cb) -> {
			var preds = new ArrayList<Predicate>();
			preds.add(cb.equal(root.get("senderUser").get("userId"), userId));
			if (status != null) {
				preds.add(cb.equal(root.get("status"), status));
			}
			if (from != null) {
				preds.add(cb.greaterThanOrEqualTo(root.get("pickupAt"), from));
			}
			if (to != null) {
				preds.add(cb.lessThan(root.get("pickupAt"), to));
			}
			if (!word.isEmpty()) {
				// LIKE 특수문자(% _)는 글자 그대로 찾도록 ! 로 막음
				char esc = '!';
				String like = "%" + word.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
				var asg = query.subquery(Long.class);
				var a = asg.from(ShipmentAssignment.class);
				asg.select(a.<Long>get("shipmentAssignmentId")).where(cb.equal(a.get("shipment"), root),
						cb.not(a.get("status").in(ShipmentAssignment.CLOSED_WITHOUT_RUN)),
						cb.like(cb.lower(a.get("driver").get("user").<String>get("name")), like, esc));
				var matches = new ArrayList<Predicate>();
				// 요청번호는 숫자(또는 #숫자)로 정확히 입력했을 때만 (숫자 칸에 LIKE 를 쓰면 DB 가 형 변환을 못 함)
				String digits = word.startsWith("#") ? word.substring(1) : word;
				if (digits.length() <= 18 && !digits.isEmpty() && digits.chars().allMatch(Character::isDigit)) {
					matches.add(cb.equal(root.get("shipmentId"), Long.parseLong(digits)));
				}
				matches.add(cb.like(cb.lower(root.<String>get("pickupAddress")), like, esc));
				matches.add(cb.like(cb.lower(root.<String>get("deliveryAddress")), like, esc));
				matches.add(cb.exists(asg));
				preds.add(cb.or(matches.toArray(Predicate[]::new)));
			}
			return cb.and(preds.toArray(Predicate[]::new));
		};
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
				shipmentCargoItemRepository.findByShipment_ShipmentIdOrderByCargoItemIdAsc(shipmentId), group, confirmedCount,
                vehicleReservations.forShipment(shipmentId).orElse(null),deliveryEstimates.find(shipmentId));
	}

    @Override
    public ShipmentDetailResponse updateDeliveryTime(Long userId,Long id,LocalDateTime input) {
        var shipment=shipmentRepository.findByIdForUpdate(id)
            .orElseThrow(() -> BusinessException.notFound("요청을 찾을 수 없습니다."));
        if(!shipment.isOwnedBy(userId)) throw BusinessException.forbidden("내 요청의 예상 하차 시각만 수정할 수 있습니다.");
        if(!java.util.EnumSet.of(ShipmentStatus.REQUESTED,ShipmentStatus.ASSIGNED,ShipmentStatus.PICKED_UP).contains(shipment.getStatus()))
            throw BusinessException.conflict("하차 완료·완료·취소된 요청의 예상 시각은 수정할 수 없습니다.");
        var estimate=deliveryEstimates.find(id);
        var at=input!=null ? input : estimate==null ? null : estimate.automaticDeliveryAt();
        if(at==null) throw BusinessException.badRequest("이전 요청에는 자동 계산값이 없습니다. 예상 하차 시각을 직접 입력해 주세요.");
        if(estimate!=null && estimate.automaticDeliveryAt()!=null && at.isBefore(estimate.automaticDeliveryAt()))
            throw BusinessException.badRequest("예상 하차 시각은 자동 계산 시각 "+estimate.automaticDeliveryAt()+" 이전으로 지정할 수 없습니다.");
        var stops=shipmentStopRepository.findByShipment_ShipmentIdOrderBySeqAsc(id);
        var assignment=assignmentRepository.findFirstByShipment_ShipmentIdAndStatusNotInOrderByShipmentAssignmentIdDesc(id,ShipmentAssignment.CLOSED_WITHOUT_RUN).orElse(null);
        if(at.isBefore(shipment.getPickupAt()) || (shipment.getDeliveryDueAt()!=null && at.isAfter(shipment.getDeliveryDueAt()))
            || (assignment!=null && assignment.getPickedUpAt()!=null && at.isBefore(assignment.getPickedUpAt()))
            || stops.stream().anyMatch(s -> s.getScheduledAt()!=null && at.isBefore(s.getScheduledAt())))
            throw BusinessException.badRequest("예상 하차 시각은 상차·경유 이후, 도착·복귀 기한 이내로 입력해 주세요.");
        vehicleLoans.refreshPlannedTime(id,shipment.getDeliveryAt(),at);
        shipment.changeDeliveryAt(at);
        vehicleReservations.refreshWindow(shipment);
        deliveryEstimates.save(id,estimate==null ? null : estimate.automaticDeliveryAt(),input==null ? "AUTO" : "MANUAL");
        return getDetail(userId,id);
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
		vehicleLoans.cancelUnstarted(shipmentId,userId,reason);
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
