package com.bootcamp.backend.vehicle.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.bootcamp.backend.vehicle.entity.Vehicle;

import jakarta.persistence.LockModeType;

public interface VehicleRepository extends JpaRepository<Vehicle, Long> {
    List<Vehicle> findByOwnerCompany_CompanyIdOrderByVehicleIdDesc(Long companyId);

	List<Vehicle> findByOwnerUser_UserIdOrderByVehicleIdDesc(Long userId);

	boolean existsByPlateNumber(String plateNumber);

	/**
	 * 내가 쓸 수 있는 차 = 내 명의 차(USER) + 나에게 현재 배정된 회사 명의 차 (로드맵 7단계).
	 * 승인 여부는 거르지 않음 (목록에는 미승인도 보여주고, 수락은 서비스에서 APPROVED 만)
	 */
	@Query("""
			select v from Vehicle v left join fetch v.ownerCompany
			where v.ownerUser.userId = :userId
			   or v.vehicleId in (select a.vehicle.vehicleId from VehicleAssignment a
			                      where a.driver.user.userId = :userId and a.endedAt is null)
			order by v.vehicleId desc
			""")
	List<Vehicle> findUsableByUserId(@Param("userId") Long userId);

	/** 차량 등록: 같은 번호 차를 잠금으로 조회 (두 기사가 같은 미승인 차를 동시에 인수하지 못하게, 7단계 2번) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select v from Vehicle v where v.plateNumber = :plateNumber")
	Optional<Vehicle> findByPlateNumberForUpdate(@Param("plateNumber") String plateNumber);

	/** 재검증: 차 행 잠금 */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select v from Vehicle v where v.vehicleId = :vehicleId")
	Optional<Vehicle> findByIdForUpdate(@Param("vehicleId") Long vehicleId);
}
