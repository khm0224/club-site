package com.bootcamp.backend.assignment.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Consumer;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.AssignmentResponse;
import com.bootcamp.backend.assignment.dto.VisitCompleteRequest;
import com.bootcamp.backend.assignment.dto.VisitCompleteRequest.OperationInput;
import com.bootcamp.backend.assignment.dto.VisitItem;
import com.bootcamp.backend.assignment.dto.VisitItem.CargoLine;
import com.bootcamp.backend.assignment.entity.AssignmentStatus;
import com.bootcamp.backend.assignment.entity.CargoOperationType;
import com.bootcamp.backend.assignment.entity.ShipmentAssignment;
import com.bootcamp.backend.assignment.entity.ShipmentCargoOperation;
import com.bootcamp.backend.assignment.entity.ShipmentStopExecution;
import com.bootcamp.backend.assignment.entity.VisitRole;
import com.bootcamp.backend.assignment.repository.ShipmentAssignmentRepository;
import com.bootcamp.backend.assignment.repository.ShipmentCargoOperationRepository;
import com.bootcamp.backend.assignment.repository.ShipmentStopExecutionRepository;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.history.service.StatusHistoryService;
import com.bootcamp.backend.notification.entity.NotificationType;
import com.bootcamp.backend.notification.service.NotificationService;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.request.entity.ShipmentCargoItem;
import com.bootcamp.backend.request.entity.ShipmentStatus;
import com.bootcamp.backend.request.entity.ShipmentStop;
import com.bootcamp.backend.request.entity.StopType;
import com.bootcamp.backend.request.entity.TripType;
import com.bootcamp.backend.request.repository.ShipmentCargoItemRepository;
import com.bootcamp.backend.request.repository.ShipmentRepository;
import com.bootcamp.backend.request.repository.ShipmentStopRepository;
import com.bootcamp.backend.settlement.service.SettlementService;
import com.bootcamp.backend.user.entity.User;
import com.bootcamp.backend.user.repository.UserRepository;

import lombok.RequiredArgsConstructor;

/**
 * P4-4 운행 단계.
 * - 출발할 때 PICKUP + 경유지별 STOP + DELIVERY, 왕복은 마지막 RETURN도 생성합니다.
 *   (배차가 ACCEPTED 가 되는 길이 여러 곳(기사 수락 · 정기 제안 수락)이라 각자 고치지 않고, 운행이 시작되는 출발에서 한 번만 만듦)
 * - 재배차되면 이전 배차의 행은 그대로 두고 새 배차가 출발할 때 새 행을 만듦 (행이 배차별이라 저절로 그렇게 됨).
 * - 순서 강제: 앞 지점이 완료되어야 다음 지점 도착 · 완료 가능.
 * - 인수자: 최종 하차 완료는 DB CHECK, 경유지 하차(DROPOFF · BOTH)는 테이블이 달라 여기서 검사.
 * - 화물 항목이 있으면 지점마다 계획(상차 · 하차할 항목)을 보여 주고, 완료 때 실제 양을 저장. 계획과 다르면 메모 필수.
 * - 상태가 바뀔 때마다 이력 + 화주(완료 확인은 기사)에게 SHIPMENT_STATUS_CHANGED 알림.
 */
@Service
@Transactional
@RequiredArgsConstructor
public class TripServiceImpl implements TripService {

	private static final String NOT_FOUND = "배차 정보를 찾을 수 없습니다.";
	private static final String NOT_MINE = "내 운송만 처리할 수 있습니다.";
	private static final String NOT_RUNNING = "운행 중인 배차만 처리할 수 있습니다. 먼저 출발해 주세요.";
	private static final String VISIT_NOT_FOUND = "이 배차의 지점이 아닙니다.";
	private static final String NOT_CURRENT = "앞 지점을 먼저 완료해 주세요. (순서대로만 진행할 수 있습니다)";
	private static final String RECEIVER_REQUIRED = "하차하는 지점은 인수자 이름을 입력해 주세요.";
	private static final String MEMO_REQUIRED = "계획과 수량 · 무게가 다르면 메모를 남겨 주세요.";

	private final ShipmentAssignmentRepository assignmentRepository;
	private final ShipmentRepository shipmentRepository;
	private final ShipmentStopRepository stopRepository;
	private final ShipmentCargoItemRepository cargoItemRepository;
	private final ShipmentStopExecutionRepository executionRepository;
	private final ShipmentCargoOperationRepository operationRepository;
	private final UserRepository userRepository;
	private final StatusHistoryService statusHistoryService;
	private final NotificationService notificationService;
	private final SettlementService settlementService;
	private final Clock clock;
    private final com.bootcamp.backend.vehicle.service.CompanyVehicleLoanService vehicleLoans;

	// ===== 기사 =====

	@Override
	public AssignmentResponse depart(Long userId, Long assignmentId) {
		ShipmentAssignment assignment = lockMine(userId, assignmentId);
		changeStatus(assignment, userId, ShipmentAssignment::depart);
        vehicleLoans.start(assignment);

		Long id = assignment.getShipmentAssignmentId();
		if (!executionRepository.existsByShipmentAssignment_ShipmentAssignmentId(id)) {
			createExecutions(assignment);
		}
		notifyShipper(assignment, "기사님이 출발했습니다", "기사님이 상차지로 출발했습니다.");
		return AssignmentResponse.from(assignment);
	}

	@Override
	@Transactional(readOnly = true)
	public List<VisitItem> getVisits(Long userId, Long assignmentId) {
		ShipmentAssignment assignment = assignmentRepository.findWithAllByShipmentAssignmentId(assignmentId)
				.orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
		if (!assignment.isDrivenBy(userId)) {
			throw BusinessException.forbidden(NOT_MINE);
		}
		return visits(assignment);
	}

	@Override
	public List<VisitItem> arrive(Long userId, Long assignmentId, Long executionId) {
		ShipmentAssignment assignment = lockMine(userId, assignmentId);
		requireRunning(assignment);
		ShipmentStopExecution target = current(executions(assignment), executionId);
		target.arrive(userRepository.getReferenceById(userId), LocalDateTime.now(clock));
		return visits(assignment);
	}

	@Override
	public AssignmentResponse completeVisit(Long userId, Long assignmentId, Long executionId,
			VisitCompleteRequest request) {
		ShipmentAssignment assignment = lockMine(userId, assignmentId);
		requireRunning(assignment);
		ShipmentStopExecution target = current(executions(assignment), executionId);
		complete(assignment, target, userId, request == null ? VisitCompleteRequest.empty() : request);
		return AssignmentResponse.from(assignment);
	}

	@Override
	public AssignmentResponse pickUp(Long userId, Long assignmentId) {
		return shortcut(userId, assignmentId, VisitRole.PICKUP, VisitCompleteRequest.empty());
	}

	@Override
	public AssignmentResponse deliver(Long userId, Long assignmentId, VisitCompleteRequest request) {
		return shortcut(userId, assignmentId, VisitRole.DELIVERY,
				request == null ? VisitCompleteRequest.empty() : request);
	}

	// ===== 화주 =====

	@Override
	@Transactional(readOnly = true)
	public List<VisitItem> getVisitsForShipper(Long userId, Long shipmentId) {
		Shipment shipment = shipmentRepository.findById(shipmentId)
				.orElseThrow(() -> BusinessException.notFound("요청을 찾을 수 없습니다."));
		if (!shipment.isOwnedBy(userId)) {
			throw BusinessException.forbidden("내 요청만 볼 수 있습니다.");
		}
		return assignmentRepository
				.findFirstByShipment_ShipmentIdAndStatusNotInOrderByShipmentAssignmentIdDesc(shipmentId,
						ShipmentAssignment.CLOSED_WITHOUT_RUN)
				.map(this::visits)
				.orElse(List.of());
	}

	@Override
	public AssignmentResponse confirm(Long userId, Long shipmentId) {
		Shipment shipment = shipmentRepository.findByIdForUpdate(shipmentId)
				.orElseThrow(() -> BusinessException.notFound("요청을 찾을 수 없습니다."));
		if (!shipment.isOwnedBy(userId)) {
			throw BusinessException.forbidden("내 요청만 완료 확인할 수 있습니다.");
		}
		Long assignmentId = assignmentRepository
				.findFirstByShipment_ShipmentIdAndStatusNotInOrderByShipmentAssignmentIdDesc(shipmentId,
						ShipmentAssignment.CLOSED_WITHOUT_RUN)
				.orElseThrow(() -> BusinessException.conflict("배차된 기사가 없습니다."))
				.getShipmentAssignmentId();
		ShipmentAssignment assignment = assignmentRepository.findByIdForUpdate(assignmentId)
				.orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
		if (assignment.getStatus() != AssignmentStatus.DELIVERED) {
			throw BusinessException.conflict("하차가 끝난 운송만 완료 확인할 수 있습니다. (현재: "
					+ assignment.getStatus().getLabel() + ")");
		}
		changeStatus(assignment, userId, ShipmentAssignment::complete);
		// P6-1 정산 1건 생성 (COMPLETED 가 된 같은 트랜잭션 → 정산이 실패하면 완료 확인도 되돌아감)
		settlementService.createFor(assignment);

		notificationService.send(assignment.getDriver().getUser().getUserId(),
				NotificationType.SHIPMENT_STATUS_CHANGED, "화주가 운송 완료를 확인했습니다",
				"[" + ApplicationServiceImpl.displayTitle(shipment) + "] 운송이 완료되었습니다. 수고하셨습니다.",
				shipment.getShipmentId());
		return AssignmentResponse.from(assignment);
	}

	// ===== 내부 =====

	/** 1차 버튼: 그 지점이 지금 지점이어야 함 → (도착 안 했으면 도착) → 완료 */
	private AssignmentResponse shortcut(Long userId, Long assignmentId, VisitRole role, VisitCompleteRequest request) {
		ShipmentAssignment assignment = lockMine(userId, assignmentId);
		requireRunning(assignment);
		// 간편 완료 API도 왕복은 복귀 완료를 대상으로 하며, 앞 지점 완료 검사는 그대로 적용합니다.
		VisitRole effectiveRole = role == VisitRole.DELIVERY
				&& assignment.getShipment().getTripType() == TripType.ROUND_TRIP ? VisitRole.RETURN : role;
		List<ShipmentStopExecution> list = executions(assignment);
		ShipmentStopExecution target = list.stream()
				.filter(e -> e.getVisitRole() == effectiveRole)
				.findFirst()
				.orElseThrow(() -> BusinessException.conflict(NOT_RUNNING));
		current(list, target.getStopExecutionId());
		if (target.getArrivedAt() == null) {
			target.arrive(userRepository.getReferenceById(userId), LocalDateTime.now(clock));
		}
		complete(assignment, target, userId, request);
		return AssignmentResponse.from(assignment);
	}

	private void complete(ShipmentAssignment assignment, ShipmentStopExecution target, Long userId,
			VisitCompleteRequest request) {
		String receiver = trimToNull(request.receiverName());
		String memo = trimToNull(request.memo());
		if (receiverRequired(target) && receiver == null) {
			throw BusinessException.badRequest(RECEIVER_REQUIRED);
		}

		Shipment shipment = assignment.getShipment();
		List<CargoLine> plan = plan(target, cargoItems(shipment));
		List<OperationInput> actual = actualOperations(plan, request.operations(), memo);

		LocalDateTime now = LocalDateTime.now(clock);
		User by = userRepository.getReferenceById(userId);
		target.complete(receiver, memo, by, now);

		Map<Long, ShipmentCargoItem> items = cargoItems(shipment).stream()
				.collect(Collectors.toMap(ShipmentCargoItem::getCargoItemId, i -> i));
		for (OperationInput op : actual) {
			operationRepository.save(ShipmentCargoOperation.of(target, items.get(op.cargoItemId()),
					op.operationType(), op.weightKg(), op.quantity(), by, now, memo));
		}

		String title = ApplicationServiceImpl.displayTitle(shipment);
		switch (target.getVisitRole()) {
			case PICKUP -> {
				changeStatus(assignment, userId, ShipmentAssignment::pickUp);
				notifyShipper(assignment, "상차가 완료되었습니다", "기사님이 [" + title + "] 화물을 실었습니다.");
			}
			case DELIVERY -> {
				if (shipment.getTripType() == TripType.ROUND_TRIP) {
					notifyShipper(assignment, "납품지 작업이 완료되었습니다",
							"기사님이 [" + title + "] 납품지 작업을 마치고 출발지로 복귀합니다. 인수자: " + receiver);
				} else {
					changeStatus(assignment, userId, ShipmentAssignment::deliver);
					notifyShipper(assignment, "하차가 완료되었습니다",
							"기사님이 [" + title + "] 하차를 마쳤습니다. 인수자: " + receiver + ". 요청 상세에서 완료 확인을 눌러 주세요.");
				}
			}
			case RETURN -> {
				if (shipment.getTripType() != TripType.ROUND_TRIP) {
					throw BusinessException.conflict("왕복 운송만 복귀 완료할 수 있습니다.");
				}
				changeStatus(assignment, userId, ShipmentAssignment::deliver);
				notifyShipper(assignment, "복귀가 완료되었습니다",
						"기사님이 [" + title + "] 출발지 복귀를 마쳤습니다. 확인자: " + receiver + ". 요청 상세에서 완료 확인을 눌러 주세요.");
			}
			case STOP -> notifyShipper(assignment, "경유지 " + target.getStop().getSeq() + " 작업이 끝났습니다",
					"기사님이 [" + title + "] 경유지 " + target.getStop().getSeq() + "(" + target.getStop().getAddress()
							+ ")에서 " + target.getStop().getStopType().getLabel() + "를 마쳤습니다.");
		}
	}

	/**
	 * 실제 작업 양: 비우면 계획 그대로. 보내면 계획과 같은 항목 · 종류여야 하고, 양이 다르면 메모 필수.
	 * 화물 항목이 없는 요청(직행, 항목 미등록)은 작업 기록 없음.
	 */
	private static List<OperationInput> actualOperations(List<CargoLine> plan, List<OperationInput> sent, String memo) {
		List<OperationInput> planned = plan.stream()
				.map(l -> new OperationInput(l.cargoItemId(), l.operationType(), l.plannedWeightKg(), l.plannedQuantity()))
				.toList();
		if (sent == null || sent.isEmpty()) {
			return planned;
		}
		Map<String, OperationInput> byKey = new HashMap<>();
		for (OperationInput op : sent) {
			if (byKey.put(key(op.cargoItemId(), op.operationType()), op) != null) {
				throw BusinessException.badRequest("같은 화물 항목을 두 번 입력했습니다.");
			}
		}
		Map<String, OperationInput> plannedByKey = planned.stream()
				.collect(Collectors.toMap(op -> key(op.cargoItemId(), op.operationType()), op -> op));
		if (!byKey.keySet().equals(plannedByKey.keySet())) {
			throw BusinessException.badRequest("이 지점에서 처리할 화물 항목을 모두, 정확히 입력해 주세요.");
		}
		boolean differs = byKey.entrySet().stream().anyMatch(e -> {
			OperationInput p = plannedByKey.get(e.getKey());
			return e.getValue().weightKg().compareTo(p.weightKg()) != 0
					|| !Objects.equals(e.getValue().quantity(), p.quantity());
		});
		if (differs && memo == null) {
			throw BusinessException.badRequest(MEMO_REQUIRED);
		}
		// 명시적인 수량 입력도 계획 순서(하차 후 상차)대로 저장합니다.
		return planned.stream().map(op -> byKey.get(key(op.cargoItemId(), op.operationType()))).toList();
	}

	private static String key(Long cargoItemId, CargoOperationType type) {
		return cargoItemId + ":" + type;
	}

	private void createExecutions(ShipmentAssignment assignment) {
		LocalDateTime now = LocalDateTime.now(clock);
		Shipment shipment = assignment.getShipment();
		executionRepository.save(ShipmentStopExecution.of(assignment, VisitRole.PICKUP, null, now));
		for (ShipmentStop stop : stopRepository.findByShipment_ShipmentIdOrderBySeqAsc(shipment.getShipmentId())) {
			executionRepository.save(ShipmentStopExecution.of(assignment, VisitRole.STOP, stop, now));
		}
		executionRepository.save(ShipmentStopExecution.of(assignment, VisitRole.DELIVERY, null, now));
		if (shipment.getTripType() == TripType.ROUND_TRIP) {
			executionRepository.save(ShipmentStopExecution.of(assignment, VisitRole.RETURN, null, now));
		}
	}

	/** PICKUP → 경유지(seq 순) → DELIVERY → 왕복일 때 RETURN */
	private List<ShipmentStopExecution> executions(ShipmentAssignment assignment) {
		return executionRepository.findByShipmentAssignment_ShipmentAssignmentId(assignment.getShipmentAssignmentId())
				.stream()
				.sorted(Comparator.comparingInt(TripServiceImpl::rank))
				.toList();
	}

	private static int rank(ShipmentStopExecution e) {
		return switch (e.getVisitRole()) {
			case PICKUP -> 0;
			case STOP -> e.getStop().getSeq();
			case DELIVERY -> 99;
			case RETURN -> 100;
		};
	}

	/** executionId 가 지금 지점(완료 안 된 첫 지점)인지 확인 */
	private static ShipmentStopExecution current(List<ShipmentStopExecution> list, Long executionId) {
		ShipmentStopExecution target = list.stream()
				.filter(e -> e.getStopExecutionId().equals(executionId))
				.findFirst()
				.orElseThrow(() -> BusinessException.notFound(VISIT_NOT_FOUND));
		ShipmentStopExecution next = list.stream().filter(e -> e.getCompletedAt() == null).findFirst().orElse(null);
		if (target.getCompletedAt() != null) {
			throw BusinessException.conflict("이미 완료한 지점입니다.");
		}
		if (next != target) {
			throw BusinessException.conflict(NOT_CURRENT);
		}
		return target;
	}

	private static boolean receiverRequired(ShipmentStopExecution e) {
		return switch (e.getVisitRole()) {
			case PICKUP -> false;
			case DELIVERY, RETURN -> true;
			case STOP -> e.getStop().getStopType() != StopType.PICKUP;
		};
	}

	private List<ShipmentCargoItem> cargoItems(Shipment shipment) {
		return cargoItemRepository.findByShipment_ShipmentIdOrderByCargoItemIdAsc(shipment.getShipmentId());
	}

	/** 지점별 하차 후 상차 계획. 회수품은 경유지 또는 납품지에서 싣고 RETURN에서 내립니다. */
	private static List<CargoLine> plan(ShipmentStopExecution e, List<ShipmentCargoItem> items) {
		List<CargoLine> lines = new ArrayList<>();
		Long stopId = e.getStop() == null ? null : e.getStop().getStopId();
		for (ShipmentCargoItem item : items) {
			Long to = item.getDeliveryStop() == null ? null : item.getDeliveryStop().getStopId();
			boolean unload = switch (e.getVisitRole()) {
				case PICKUP -> false;
				case STOP -> stopId.equals(to);
				case DELIVERY -> to == null && !item.isReturnsToOrigin();
				case RETURN -> item.isReturnsToOrigin();
			};
			if (unload) {
				lines.add(line(item, CargoOperationType.UNLOAD));
			}
		}
		for (ShipmentCargoItem item : items) {
			Long from = item.getPickupStop() == null ? null : item.getPickupStop().getStopId();
			boolean load = switch (e.getVisitRole()) {
				case PICKUP -> from == null && !item.isReturnsToOrigin();
				case STOP -> stopId.equals(from);
				case DELIVERY -> from == null && item.isReturnsToOrigin();
				case RETURN -> false;
			};
			if (load) {
				lines.add(line(item, CargoOperationType.LOAD));
			}
		}
		return lines;
	}

	private static CargoLine line(ShipmentCargoItem item, CargoOperationType type) {
		return new CargoLine(item.getCargoItemId(), item.getName(), item.getQuantityUnit(), type, type.getLabel(),
				item.getWeightKg(), item.getQuantity(), null, null);
	}

	private List<VisitItem> visits(ShipmentAssignment assignment) {
		List<ShipmentStopExecution> list = executions(assignment);
		if (list.isEmpty()) {
			return List.of();
		}
		Shipment s = assignment.getShipment();
		List<ShipmentCargoItem> items = cargoItems(s);
		Map<String, ShipmentCargoOperation> done = new LinkedHashMap<>();
		for (ShipmentCargoOperation op : operationRepository.findByStopExecution_StopExecutionIdIn(
				list.stream().map(ShipmentStopExecution::getStopExecutionId).toList())) {
			done.put(op.getStopExecution().getStopExecutionId() + ":" + key(op.getCargoItem().getCargoItemId(),
					op.getOperationType()), op);
		}
		boolean running = assignment.getStatus() == AssignmentStatus.DEPARTED
				|| assignment.getStatus() == AssignmentStatus.PICKED_UP;
		ShipmentStopExecution next = list.stream().filter(e -> e.getCompletedAt() == null).findFirst().orElse(null);

		List<VisitItem> result = new ArrayList<>();
		for (int i = 0; i < list.size(); i++) {
			ShipmentStopExecution e = list.get(i);
			List<CargoLine> cargo = plan(e, items).stream().map(l -> {
				ShipmentCargoOperation op = done.get(e.getStopExecutionId() + ":" + key(l.cargoItemId(), l.operationType()));
				return op == null ? l
						: new CargoLine(l.cargoItemId(), l.name(), l.quantityUnit(), l.operationType(),
								l.operationLabel(), l.plannedWeightKg(), l.plannedQuantity(), op.getWeightKg(),
								op.getQuantity());
			}).toList();
			result.add(item(i, e, s, cargo, running && e == next));
		}
		return result;
	}

	private static VisitItem item(int order, ShipmentStopExecution e, Shipment s, List<CargoLine> cargo,
			boolean current) {
		boolean receiver = receiverRequired(e);
		return switch (e.getVisitRole()) {
			case PICKUP -> new VisitItem(e.getStopExecutionId(), order, e.getVisitRole(), e.getVisitRole().getLabel(),
					null, null, s.getPickupAddress(), s.getPickupDetailAddress(), s.getPickupLat(), s.getPickupLng(),
					s.getPickupContactName(), s.getPickupContactPhone(), s.getPickupMemo(), s.getPickupAt(),
					e.getArrivedAt(), e.getCompletedAt(), e.getReceiverName(), e.getMemo(), receiver, current, cargo);
			case DELIVERY -> new VisitItem(e.getStopExecutionId(), order, e.getVisitRole(),
					e.getVisitRole().getLabel(), null, null, s.getDeliveryAddress(), s.getDeliveryDetailAddress(),
					s.getDeliveryLat(), s.getDeliveryLng(), s.getDeliveryContactName(), s.getDeliveryContactPhone(),
					s.getDeliveryMemo(), s.getDeliveryAt(), e.getArrivedAt(), e.getCompletedAt(), e.getReceiverName(),
					e.getMemo(), receiver, current, cargo);
			case RETURN -> new VisitItem(e.getStopExecutionId(), order, e.getVisitRole(), e.getVisitRole().getLabel(),
					null, null, s.getPickupAddress(), s.getPickupDetailAddress(), s.getPickupLat(), s.getPickupLng(),
					s.getPickupContactName(), s.getPickupContactPhone(), s.getPickupMemo(), s.getDeliveryDueAt(),
					e.getArrivedAt(), e.getCompletedAt(), e.getReceiverName(), e.getMemo(), receiver, current, cargo);
			case STOP -> {
				ShipmentStop st = e.getStop();
				yield new VisitItem(e.getStopExecutionId(), order, e.getVisitRole(),
						e.getVisitRole().getLabel() + " " + st.getSeq(), st.getStopType(), st.getStopType().getLabel(),
						st.getAddress(), st.getDetailAddress(), st.getLat(), st.getLng(), st.getContactName(),
						st.getContactPhone(), st.getMemo(), st.getScheduledAt(), e.getArrivedAt(), e.getCompletedAt(),
						e.getReceiverName(), e.getMemo(), receiver, current, cargo);
			}
		};
	}

	private ShipmentAssignment lockMine(Long userId, Long assignmentId) {
		ShipmentAssignment assignment = assignmentRepository.findByIdForUpdate(assignmentId)
				.orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
		if (!assignment.isDrivenBy(userId)) {
			throw BusinessException.forbidden(NOT_MINE);
		}
		return assignment;
	}

	private static void requireRunning(ShipmentAssignment assignment) {
		if (assignment.getStatus() != AssignmentStatus.DEPARTED
				&& assignment.getStatus() != AssignmentStatus.PICKED_UP) {
			throw BusinessException.conflict(NOT_RUNNING + " (현재: " + assignment.getStatus().getLabel() + ")");
		}
	}

	/** 배차 상태 변경 + 배차 이력 1행 + (요청 상태가 바뀌었으면) 요청 이력 1행 */
	private void changeStatus(ShipmentAssignment assignment, Long userId, Consumer<ShipmentAssignment> action) {
		AssignmentStatus assignmentBefore = assignment.getStatus();
		ShipmentStatus shipmentBefore = assignment.getShipment().getStatus();
		action.accept(assignment);
		statusHistoryService.recordAssignment(assignment, assignmentBefore, userId, null);
		if (assignment.getShipment().getStatus() != shipmentBefore) {
			statusHistoryService.recordShipment(assignment.getShipment(), shipmentBefore, userId, null);
		}
	}

	private void notifyShipper(ShipmentAssignment assignment, String title, String body) {
		Shipment s = assignment.getShipment();
		notificationService.send(s.getSenderUser().getUserId(), NotificationType.SHIPMENT_STATUS_CHANGED, title,
				assignment.getDriver().getUser().getName() + " " + body, s.getShipmentId());
	}

	private static String trimToNull(String v) {
		return v == null || v.isBlank() ? null : v.trim();
	}
}
