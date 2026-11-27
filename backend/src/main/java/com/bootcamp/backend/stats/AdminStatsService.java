package com.bootcamp.backend.stats;

import java.time.Clock;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 관리자 통계 (서비스 개선용). 기간(최근 N일, 서울 날짜) 동안 하루에 몇 건이 들어오고 처리되는지 + 핵심 지표.
 * 읽기 전용 SQL 한 묶음 (JPA 로 하나씩 불러 세면 느려서 JdbcTemplate). 금액 · 건수는 차량 1대 = 요청 1행 기준
 * - 일별: 요청 등록(requested_at) · 배차 확정(accepted_at) · 운송 완료(정산 생성 = 화주 완료 확인) · 취소 · 신규 가입 · 완료 운임 · 수수료
 * - 지표: 매칭률 · 평균 매칭 시간(등록 → 첫 배차 수락) · 취소율 · 완료 운임 합(GMV) · 수수료 수익 · 미수금(입금 대기)
 * - 깔때기(기간에 등록된 요청): 등록 → 지원 받음 → 배차 확정 → 하차 완료 → 완료 확인
 * - 결제 방식 · 상차 지역 TOP 6 · 회원 수
 */
@Service
@Transactional(readOnly = true)
public class AdminStatsService {

	// 앞뒤 공백 필수: 텍스트 블록은 줄 끝 공백을 지우고, 여는 """ 뒤 줄바꿈도 안 넣어서 앞뒤 낱말과 붙어 버림
	private static final String RANGE = " s.requested_at >= :from and s.requested_at < :to ";

	private final NamedParameterJdbcTemplate jdbc;
	private final Clock clock;

	public AdminStatsService(NamedParameterJdbcTemplate jdbc, Clock clock) {
		this.jdbc = jdbc;
		this.clock = clock;
	}

	public Map<String, Object> stats(int days) {
		int n = Math.clamp(days, 7, 90);
		LocalDate today = LocalDate.now(clock);
		LocalDate first = today.minusDays(n - 1L);
		MapSqlParameterSource p = new MapSqlParameterSource()
				.addValue("first", java.sql.Date.valueOf(first))
				.addValue("last", java.sql.Date.valueOf(today))
				.addValue("from", first.atStartOfDay())
				.addValue("to", today.plusDays(1).atStartOfDay());

		Map<String, Object> out = new LinkedHashMap<>();
		out.put("days", n);
		out.put("from", first.toString());
		out.put("to", today.toString());
		out.put("daily", jdbc.queryForList("""
				with d as (select generate_series(cast(:first as date), cast(:last as date), interval '1 day')::date as day),
				req as (select cast(requested_at as date) as day, count(*) n from shipments
				        where requested_at >= :from and requested_at < :to group by 1),
				acc as (select cast(accepted_at as date) as day, count(*) n from shipment_assignments
				        where accepted_at >= :from and accepted_at < :to group by 1),
				done as (select cast(created_at as date) as day, count(*) n, sum(fare_amount) fare, sum(commission_amount) fee
				         from settlements where created_at >= :from and created_at < :to and status <> 'CANCELLED' group by 1),
				can as (select cast(updated_at as date) as day, count(*) n from shipments
				        where status = 'CANCELLED' and updated_at >= :from and updated_at < :to group by 1),
				usr as (select cast(created_at as date) as day, count(*) n from users
				        where created_at >= :from and created_at < :to group by 1)
				select to_char(d.day, 'YYYY-MM-DD') as "date",
				       coalesce(req.n, 0) as "requested", coalesce(acc.n, 0) as "assigned",
				       coalesce(done.n, 0) as "completed", coalesce(can.n, 0) as "cancelled",
				       coalesce(usr.n, 0) as "signups",
				       coalesce(done.fare, 0) as "fare", coalesce(done.fee, 0) as "commission"
				from d left join req on req.day = d.day left join acc on acc.day = d.day left join done on done.day = d.day
				       left join can on can.day = d.day left join usr on usr.day = d.day
				order by d.day
				""", p));

		out.put("kpi", jdbc.queryForMap("""
				with cohort as (
				  select s.shipment_id, s.status, s.requested_at,
				         (select min(a.accepted_at) from shipment_assignments a where a.shipment_id = s.shipment_id) first_accept
				  from shipments s where """ + RANGE + """
				)
				select (select count(*) from cohort) as "requested",
				       (select count(*) from cohort where first_accept is not null) as "matched",
				       (select count(*) from cohort where status = 'CANCELLED') as "cancelled",
				       (select count(*) from cohort where status = 'REQUESTED') as "open",
				       (select round(avg(extract(epoch from (first_accept - requested_at)) / 60)) from cohort where first_accept is not null) as "avgMatchMinutes",
				       (select count(*) from settlements where created_at >= :from and created_at < :to and status <> 'CANCELLED') as "completed",
				       (select coalesce(sum(fare_amount), 0) from settlements where created_at >= :from and created_at < :to and status <> 'CANCELLED') as "gmv",
				       (select coalesce(sum(commission_amount), 0) from settlements where created_at >= :from and created_at < :to and status <> 'CANCELLED') as "commission",
				       (select coalesce(sum(coalesce(agreed_fare, estimated_fare)), 0) from shipments where payment_status = 'WAITING' and status <> 'CANCELLED') as "receivable",
				       (select count(*) from shipments where payment_status = 'WAITING' and status <> 'CANCELLED') as "receivableCount",
				       (select coalesce(sum(driver_payout_amount), 0) from settlements where status = 'CONFIRMED') as "payoutDue",
				       (select count(*) from shipments where cast(requested_at as date) = cast(:last as date)) as "todayRequested",
				       (select count(*) from settlements where cast(created_at as date) = cast(:last as date) and status <> 'CANCELLED') as "todayCompleted"
				""", p));

		out.put("funnel", jdbc.queryForMap("""
				select count(*) as "requested",
				       count(*) filter (where exists (select 1 from shipment_applications ap where ap.shipment_id = s.shipment_id)) as "applied",
				       count(*) filter (where exists (select 1 from shipment_assignments a where a.shipment_id = s.shipment_id and a.accepted_at is not null)) as "assigned",
				       count(*) filter (where s.status in ('DELIVERED', 'COMPLETED')) as "delivered",
				       count(*) filter (where s.status = 'COMPLETED') as "completed"
				from shipments s where """ + RANGE, p));

		out.put("paymentMethods", jdbc.queryForList("""
				select s.payment_method as "method", count(*) as "count",
				       coalesce(sum(coalesce(s.agreed_fare, s.estimated_fare)), 0) as "amount"
				from shipments s where """ + RANGE + """
				 and s.status <> 'CANCELLED'
				group by s.payment_method order by 2 desc
				""", p));

		out.put("regions", jdbc.queryForList("""
				select s.pickup_sido as "region", count(*) as "count"
				from shipments s where """ + RANGE + """
				group by s.pickup_sido order by 2 desc, 1 limit 6
				""", p));

		out.put("members", jdbc.queryForMap("""
				select count(*) filter (where is_driver and status = 'ACTIVE') as "drivers",
				       count(*) filter (where is_requester and status = 'ACTIVE') as "requesters",
				       count(*) filter (where created_at >= :from and created_at < :to) as "newMembers"
				from users
				""", p));
		return out;
	}
}
