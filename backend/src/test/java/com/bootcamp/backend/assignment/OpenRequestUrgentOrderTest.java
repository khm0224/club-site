package com.bootcamp.backend.assignment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.bootcamp.backend.assignment.dto.OpenShipmentListItem;
import com.bootcamp.backend.assignment.service.AcceptService;
import com.bootcamp.backend.request.dto.ShipmentSummary;
import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * P4 2단계 (계획 5-6): 기사 공개 목록은 정렬과 관계없이 긴급 요청을 맨 위에 둔다.
 * OpenRequestVisibilityTest 와 같은 준비: 트랜잭션 안에서 [시드①] 행을 복사하고 끝나면 되돌림.
 * 다른 테스트 클래스가 HTTP 로 남긴 긴급 행(같은 테스트 DB)이 순서를 흔들지 않게, 이 트랜잭션 안에서만 다른 행의 긴급을 끈다.
 */
@Transactional
class OpenRequestUrgentOrderTest extends Ver18SpringTest {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	AcceptService acceptService;

	@BeforeEach
	void onlyThisTestsRowsAreUrgent() {
		jdbc.update("update shipments set is_urgent = false where is_urgent");
	}

	@Test
	void 긴급_요청은_최신_운임_상차_어느_정렬에서도_첫_줄이다() {
		// 긴급: 가장 먼저 등록(번호 가장 작음), 운임 가장 낮음, 상차 가장 늦음 → 원래 정렬로는 어디서도 첫 줄이 아님
		long urgent = shipment(now().plusDays(5), 100_000, true);
		long expensive = shipment(now().plusDays(2), 900_000, false);
		long soon = shipment(now().plusHours(3), 150_000, false);

		for (String sort : List.of("latest", "fare", "pickup")) {
			List<ShipmentSummary> rows = list(sort, 1, 50);
			assertEquals(urgent, rows.getFirst().shipmentId(), sort);
			assertTrue(rows.getFirst().urgent(), sort);
		}
		// 긴급 다음부터는 원래 정렬 그대로
		assertEquals(soon, list("latest", 1, 50).get(1).shipmentId());
		assertEquals(expensive, list("fare", 1, 50).get(1).shipmentId());
		assertEquals(soon, list("pickup", 1, 50).get(1).shipmentId());
	}

	@Test
	void 긴급이_없으면_순서가_지금과_같다() {
		shipment(now().plusDays(2), 300_000, false);
		shipment(now().plusDays(1), 500_000, false);

		List<ShipmentSummary> latest = list("latest", 1, 50);
		for (int i = 1; i < latest.size(); i++) {
			assertTrue(latest.get(i - 1).shipmentId() > latest.get(i).shipmentId(), "latest = 번호 큰 순");
		}
		List<ShipmentSummary> fare = list("fare", 1, 50);
		for (int i = 1; i < fare.size(); i++) {
			assertTrue(fare.get(i - 1).estimatedFare().compareTo(fare.get(i).estimatedFare()) >= 0, "fare = 운임 높은 순");
		}
		List<ShipmentSummary> pickup = list("pickup", 1, 50);
		for (int i = 1; i < pickup.size(); i++) {
			assertTrue(!pickup.get(i - 1).pickupAt().isAfter(pickup.get(i).pickupAt()), "pickup = 상차 빠른 순");
		}
		assertTrue(latest.size() >= 2 && latest.stream().noneMatch(ShipmentSummary::urgent));
	}

	@Test
	void 긴급_직행_3대_묶음은_한_줄로_맨_위에_있다() {
		UUID group = UUID.randomUUID();
		long first = grouped(shipment(now().plusDays(4), 120_000, true), group);
		grouped(shipment(now().plusDays(4), 120_000, true), group);
		grouped(shipment(now().plusDays(4), 120_000, true), group);
		shipment(now().plusDays(1), 800_000, false); // 나중에 등록 · 운임 높음 · 상차 빠름

		for (String sort : List.of("latest", "fare", "pickup")) {
			List<OpenShipmentListItem> items = acceptService.getOpenList(sort, 1, 50).getContent();
			OpenShipmentListItem top = items.getFirst();
			assertEquals(first, top.item().shipment().shipmentId(), sort);
			assertEquals(3, top.groupTotal(), sort);
			assertEquals(1, items.stream().filter(i -> group.equals(i.item().shipment().groupId())).count(), sort);
		}
	}

	@Test
	void 쪽을_나눠_받아도_빠지거나_겹치는_요청이_없다() {
		shipment(now().plusDays(3), 100_000, true);
		shipment(now().plusDays(2), 200_000, false);
		shipment(now().plusDays(2), 300_000, false);
		shipment(now().plusDays(1), 400_000, false);

		List<Long> paged = new ArrayList<>();
		for (int page = 1; page <= 2; page++) {
			list("latest", page, 2).forEach(s -> paged.add(s.shipmentId()));
		}
		assertEquals(4, paged.size());
		assertEquals(4, new HashSet<>(paged).size(), "겹치는 요청 없음");
		assertEquals(list("latest", 1, 50).stream().limit(4).map(ShipmentSummary::shipmentId).toList(), paged,
				"한 번에 받은 앞 4건과 같음");
	}

	// ===== helpers (OpenRequestVisibilityTest 와 같은 방식) =====

	private static LocalDateTime now() {
		return LocalDateTime.now(SEOUL).truncatedTo(ChronoUnit.MINUTES);
	}

	private List<ShipmentSummary> list(String sort, int page, int size) {
		return acceptService.getOpenList(sort, page, size).getContent().stream().map(i -> i.item().shipment()).toList();
	}

	/** 시드① 행을 복사해 배차 대기 · 상차 시각 · 운임 · 긴급만 바꾼 요청 */
	private long shipment(LocalDateTime pickupAt, int fare, boolean urgent) {
		String cols = String.join(", ", jdbc.queryForList("""
				select column_name from information_schema.columns
				where table_name = 'shipments' and column_name <> 'shipment_id' order by ordinal_position""",
				String.class));
		Long id = jdbc.queryForObject("insert into shipments (" + cols + ") select " + cols
				+ " from shipments where title like '[시드①]%' returning shipment_id", Long.class);
		LocalDateTime requestedAt = pickupAt.minusDays(1);
		jdbc.update("""
				update shipments set title = ?, status = 'REQUESTED', pickup_at = ?, requested_at = ?,
				       excluded_cargo_confirmed_at = ?, updated_at = null, delivery_at = null, delivery_due_at = null,
				       group_id = null, estimated_fare = ?, is_urgent = ?
				where shipment_id = ?""", "[P4-urgent] " + id, pickupAt, requestedAt, requestedAt,
				BigDecimal.valueOf(fare), urgent, id);
		return id;
	}

	private long grouped(long shipmentId, UUID groupId) {
		jdbc.update("update shipments set group_id = ? where shipment_id = ?", groupId, shipmentId);
		return shipmentId;
	}
}
