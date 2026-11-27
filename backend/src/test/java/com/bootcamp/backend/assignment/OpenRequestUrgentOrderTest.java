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
 * P4 2단계 (계획 5-6) + a6c8300: 기사 공개 목록에서 운임 · 상차 정렬은 긴급 요청을 맨 위에, 최신순은 등록 순서.
 * OpenRequestVisibilityTest 와 같은 준비: 트랜잭션 안에서 [시드①] 행을 복사하고 끝나면 되돌림.
 * 다른 테스트 클래스가 HTTP 로 남긴 긴급 행(같은 테스트 DB)이 순서를 흔들지 않게, 이 트랜잭션 안에서만 다른 행의 긴급을 끈다.
 */
@Transactional
class OpenRequestUrgentOrderTest extends Ver18SpringTest {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private int seq;

	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	AcceptService acceptService;

	@BeforeEach
	void onlyThisTestsRowsAreUrgent() {
		jdbc.update("update shipments set is_urgent = false where is_urgent");
	}

	// 정렬 규칙 (a6c8300 뒤): 운임 · 상차 정렬은 긴급을 맨 위에, 최신순은 긴급이라고 올리지 않고 등록 순서
	// (오래 기다림 AND 긴급일 때만 한 번 끌어올림 — OpenListBoostTest). 같은 테스트 DB 에 다른 테스트가 남긴
	// 모집 중 요청(상차 12시간 안 = 자동 긴급 포함)이 섞여 있어도 흔들리지 않게, 이 테스트가 만든 요청끼리의 순서만 봄
	@Test
	void 운임_상차_정렬에서는_긴급이_첫_줄이고_최신순은_등록_순서다() {
		long urgent = shipment(now().plusDays(5), 100_000, true);
		long expensive = shipment(now().plusDays(2), 900_000, false);
		long cheap = shipment(now().plusDays(1), 50_000, false);
		List<Long> mine = List.of(urgent, expensive, cheap);

		assertEquals(List.of(urgent, expensive, cheap), ownOrder("fare", mine), "fare");
		assertEquals(List.of(urgent, cheap, expensive), ownOrder("pickup", mine), "pickup");
		assertEquals(List.of(cheap, expensive, urgent), ownOrder("latest", mine), "latest = 최근 등록 순");
		assertTrue(ownItems("fare", mine, null).getFirst().item().shipment().urgent());
	}

	@Test
	void 긴급이_없으면_정렬마다_원래_순서다() {
		long older = shipment(now().plusDays(2), 300_000, false);
		long newer = shipment(now().plusDays(1), 500_000, false);
		List<Long> mine = List.of(older, newer);

		assertEquals(List.of(newer, older), ownOrder("latest", mine), "latest = 최근 등록 순");
		assertEquals(List.of(newer, older), ownOrder("fare", mine), "fare = 운임 높은 순");
		assertEquals(List.of(newer, older), ownOrder("pickup", mine), "pickup = 상차 빠른 순");
		assertTrue(ownItems("latest", mine, null).stream().noneMatch(i -> i.item().shipment().urgent()));
	}

	@Test
	void 긴급_직행_3대_묶음은_한_줄로_보이고_운임_상차_정렬에서_맨_위다() {
		UUID group = UUID.randomUUID();
		long first = grouped(shipment(now().plusDays(4), 120_000, true), group);
		grouped(shipment(now().plusDays(4), 120_000, true), group);
		grouped(shipment(now().plusDays(4), 120_000, true), group);
		long other = shipment(now().plusDays(1), 800_000, false); // 나중에 등록 · 운임 높음 · 상차 빠름

		for (String sort : List.of("latest", "fare", "pickup")) {
			List<OpenShipmentListItem> items = ownItems(sort, List.of(other), group);
			assertEquals(1, items.stream().filter(i -> group.equals(i.item().shipment().groupId())).count(), sort);
			OpenShipmentListItem rep = items.stream().filter(i -> group.equals(i.item().shipment().groupId())).findFirst().orElseThrow();
			assertEquals(first, rep.item().shipment().shipmentId(), sort);
			assertEquals(3, rep.groupTotal(), sort);
		}
		assertEquals(first, ownItems("fare", List.of(other), group).getFirst().item().shipment().shipmentId());
		assertEquals(first, ownItems("pickup", List.of(other), group).getFirst().item().shipment().shipmentId());
		assertEquals(other, ownItems("latest", List.of(other), group).getFirst().item().shipment().shipmentId());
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

	/** 모든 쪽을 넘기며 이 테스트가 만든 줄만 (ids 또는 groupId 묶음), 목록 순서 그대로 */
	private List<OpenShipmentListItem> ownItems(String sort, List<Long> ids, UUID groupId) {
		List<OpenShipmentListItem> out = new ArrayList<>();
		for (int page = 1; page <= 40; page++) {
			var res = acceptService.getOpenList(sort, page, 50);
			for (OpenShipmentListItem i : res.getContent()) {
				ShipmentSummary s = i.item().shipment();
				if (ids.contains(s.shipmentId()) || (groupId != null && groupId.equals(s.groupId()))) {
					out.add(i);
				}
			}
			if (page >= res.getTotalPages()) {
				break;
			}
		}
		return out;
	}

	private List<Long> ownOrder(String sort, List<Long> ids) {
		return ownItems(sort, ids, null).stream().map(i -> i.item().shipment().shipmentId()).toList();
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
		// 등록 시각 = 만든 순서대로 1분씩 뒤 (모두 1시간 안 → 오래 기다림 아님, 끌어올림 없음)
		LocalDateTime requestedAt = now().minusMinutes(60).plusMinutes(seq++);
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
