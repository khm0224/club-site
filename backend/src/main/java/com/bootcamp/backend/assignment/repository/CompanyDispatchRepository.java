package com.bootcamp.backend.assignment.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.request.entity.RequestType;
import com.bootcamp.backend.request.entity.Shipment;
import com.bootcamp.backend.user.entity.AffiliationType;
import com.bootcamp.backend.user.entity.Driver;

/**
 * P3-5b 회사 직접 배차용 조회 (배차 · 기사 파트 안에 둠: 요청 · 회원 저장소는 다른 파트 담당).
 * 잠그기 전에 쓰는 조회는 엔티티를 읽지 않고 값만 (먼저 읽어 두면 뒤의 잠금 조회가 영속성 컨텍스트의 옛 값을 돌려주므로).
 */
public interface CompanyDispatchRepository extends Repository<Shipment, Long> {

	/** 요청의 묶음 · 요청자 값 (권한 확인 · 잠글 행 찾기용) */
	interface DispatchRef {
		Long getShipmentId();

		UUID getGroupId();

		RequestType getRequestType();

		Long getSenderUserId();

		Long getSenderCompanyId();
	}

	@Query("""
			select s.shipmentId as shipmentId, s.groupId as groupId, s.requestType as requestType,
			       s.senderUser.userId as senderUserId, sc.companyId as senderCompanyId
			from Shipment s left join s.senderCompany sc
			where s.shipmentId = :id
			""")
	Optional<DispatchRef> findDispatchRef(@Param("id") Long id);

	/**
	 * P3-6a 회사 배차 취소 첫 단계: 이 배차가 이 요청(행)의 것일 때만 그 요청의 값. 짝이 안 맞거나 없는 번호면 비어 있음 → 404.
	 * 엔티티를 읽지 않음 (뒤에서 요청 · 배차 행을 잠그고 새로 읽음)
	 */
	@Query("""
			select s.shipmentId as shipmentId, s.groupId as groupId, s.requestType as requestType,
			       s.senderUser.userId as senderUserId, sc.companyId as senderCompanyId
			from ShipmentAssignment a join a.shipment s left join s.senderCompany sc
			where a.shipmentAssignmentId = :assignmentId and s.shipmentId = :shipmentId
			""")
	Optional<DispatchRef> findCancelRef(@Param("shipmentId") Long shipmentId,
			@Param("assignmentId") Long assignmentId);

	/** 이 기사가 이 회사의 ACTIVE 소속이고 DRIVER 역할이면 그 기사의 user_id (값만, 기사 행은 읽지 않음) */
	@Query("""
			select d.user.userId from Driver d, CompanyMember m join m.roles r
			where d.driverId = :driverId and m.user = d.user and m.company.companyId = :companyId
			  and m.status = com.bootcamp.backend.user.entity.MemberStatus.ACTIVE
			  and r = com.bootcamp.backend.user.entity.CompanyRole.DRIVER
			""")
	Optional<Long> findActiveDriverUserId(@Param("companyId") Long companyId, @Param("driverId") Long driverId);

	/** 후보 기사 한 줄: 기사(+ 회원) + 이 회사와의 운전자 관계 (직영 · 지입) */
	interface CompanyDriverRow {
		Driver getDriver();

		AffiliationType getAffiliationType();
	}

	/** 이 회사 ACTIVE 소속 중 DRIVER 역할인 기사 (이름 · 번호순). 읽기 전용 목록용 */
	@Query("""
			select d as driver, m.affiliationType as affiliationType
			from CompanyMember m join m.roles r, Driver d join fetch d.user u
			where m.company.companyId = :companyId and m.user = d.user
			  and m.status = com.bootcamp.backend.user.entity.MemberStatus.ACTIVE
			  and r = com.bootcamp.backend.user.entity.CompanyRole.DRIVER
			order by u.name, d.driverId
			""")
	List<CompanyDriverRow> findActiveCompanyDrivers(@Param("companyId") Long companyId);
}
