package com.bootcamp.backend.request.service;

import java.math.*;
import java.util.*;
import com.bootcamp.backend.common.exception.BusinessException;
import com.bootcamp.backend.request.dto.*;
import com.bootcamp.backend.request.entity.*;

/** Shared pure allocation used by both quotation and persistence. */
public final class CargoAllocation {
    private CargoAllocation() {}
    public record Input(TripType tripType, int stopCount, int vehicleCount, BigDecimal requiredTonnage,
        CargoType cargoType, PackagingType unit, Integer quantity, BigDecimal weightKg,
        List<ShipmentCargoItemRequest> cargoItems) {}
    public static Input input(ShipmentCreateRequest r) {
        return new Input(r.getTripType(),r.getStops().size(),r.getVehicleCount(),r.getRequiredTonnage(),
            r.getCargoType(),r.getCargoPackagingType(),r.getCargoQuantity(),r.getCargoWeightKg(),r.getCargoItems());
    }
    public static List<CargoPlan> allocate(Input input) {
        CargoPlan total = input.cargoItems().isEmpty() ? null : planCargo(input);
        if (total == null && (input.unit() == null || input.quantity() == null || input.weightKg() == null))
            throw BusinessException.badRequest("포장 형태·수량·무게를 입력해 주세요.");
        return distributeCargo(input,total);
    }
    public static CargoPlan planCargo(ShipmentCreateRequest req) { return planCargo(input(req)); }
    public static List<CargoPlan> distributeCargo(ShipmentCreateRequest req, CargoPlan plan) {
        return distributeCargo(input(req),plan);
    }
	public record CargoRow(String name, int pickupSeq, int deliverySeq, int quantity, BigDecimal weightKg) {}

	public record CargoPlan(List<CargoRow> rows, PackagingType unit, int quantity, BigDecimal weightKg,
			BigDecimal maxOnboardKg, List<StopType> stopTypes) {}

	private static CargoPlan planCargo(Input req) {
		int finalSeq = req.stopCount() + 1;
		boolean roundTrip = req.tripType() == TripType.ROUND_TRIP;
		int endSeq = finalSeq + (roundTrip ? 1 : 0);
		PackagingType unit = req.cargoItems().getFirst().quantityUnit();
		var rows = new ArrayList<CargoRow>();
		long totalQuantity = 0;
		BigDecimal totalWeight = BigDecimal.ZERO;

		for (ShipmentCargoItemRequest item : req.cargoItems()) {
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

		return summarizeCargo(req, rows, unit, req.vehicleCount() == 1, true);
	}

	/**
	 * 전체 포장 수량을 차량에 균등 배분합니다(50개/3대 → 17·17·16개).
	 * 하차 지점별 수량을 순환 배분하며 남는 수량은 직전 배분 다음 차량부터 나눕니다.
	 * 무게는 누적 비율의 차이로 계산하여 반올림 후에도 전체·하차 지점별 총무게를 보존합니다.
	 * 나중에 직접 지정 배분을 지원할 때 이 메서드의 차량별 계획 생성 부분을 교체하면 됩니다.
	 */
	private static List<CargoPlan> distributeCargo(Input req, CargoPlan total) {
		int count = req.vehicleCount();
		if (count == 1) return java.util.Collections.singletonList(total);
		if (total == null) {
			if (req.stopCount() > 0) {
				throw BusinessException.badRequest("여러 대 경유 요청은 화물별 상·하차 계획을 입력해 주세요.");
			}
			// 화물 요약만 보내는 기존 직행 API도 동일한 총량 배분으로 지원합니다.
			total = summarizeCargo(req, List.of(new CargoRow(req.cargoType().getLabel(), 0, 1,
					req.quantity(), req.weightKg())), req.unit(), false, true);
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

	static CargoPlan validatedPlan(Input input, List<CargoRow> rows, PackagingType unit) {
        if (rows.isEmpty()) throw BusinessException.badRequest("작업이 없는 차량은 모집할 수 없습니다.");
        return summarizeCargo(input, rows, unit, true, false);
    }
	private static BigDecimal proportional(BigDecimal total, int part, int quantity) {
		return total.multiply(BigDecimal.valueOf(part)).divide(BigDecimal.valueOf(quantity), 2, RoundingMode.HALF_UP);
	}

	/** 총 요청에서는 모든 경유지의 작업을 확인하고, 배분 후에는 차량별 적재 한도를 확인합니다. */
	private static CargoPlan summarizeCargo(Input req, List<CargoRow> rows, PackagingType unit,
			boolean checkCapacity, boolean requireStopWork) {
		int finalSeq = req.stopCount() + 1;
		int endSeq = finalSeq + (req.tripType() == TripType.ROUND_TRIP ? 1 : 0);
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
		if (checkCapacity && maxOnboard.compareTo(req.requiredTonnage().movePointRight(3)) > 0) {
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

}

