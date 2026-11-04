package com.bootcamp.backend.vehicle.entity;

import java.time.LocalDateTime;

import com.bootcamp.backend.user.entity.CompanyMember;
import com.bootcamp.backend.user.entity.Driver;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 회사 명의 차를 지금 어느 기사가 쓰는지 - vehicle_assignments (기간이 있는 이력).
 * "차 1대 = 현재 배정 1개" 는 부분 UNIQUE(ux_vehicle_one_active_assignment)로 막음 → 로드맵 4-3 (4)
 * 옛 배정 end() 뒤 새 배정을 저장할 때는 사이에 flush() (7단계 5번)
 */
@Entity
@Table(name = "vehicle_assignments",
		indexes = @Index(name = "ix_vehicle_assignments_driver", columnList = "driver_id, ended_at"))
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class VehicleAssignment {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long assignmentId;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "vehicle_id", nullable = false)
	private Vehicle vehicle;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "driver_id", nullable = false)
	private Driver driver;

	/** 어느 소속으로 쓰는 차인지. 회사 명의 차 배정이면 반드시 지정 */
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "company_member_id")
	private CompanyMember companyMember;

	@Column(nullable = false)
	private LocalDateTime assignedAt;

	private LocalDateTime endedAt;

	public static VehicleAssignment assign(Vehicle vehicle, Driver driver, CompanyMember companyMember) {
		if (vehicle.getOwnerType() != OwnerType.COMPANY || companyMember == null) {
			throw new IllegalStateException("배정은 회사 명의 차에만, 소속을 지정해서 만듭니다.");
		}
		VehicleAssignment a = new VehicleAssignment();
		a.vehicle = vehicle;
		a.driver = driver;
		a.companyMember = companyMember;
		a.assignedAt = LocalDateTime.now();
		return a;
	}

	public void end() {
		if (endedAt == null) {
			endedAt = LocalDateTime.now();
		}
	}

	public boolean isActive() {
		return endedAt == null;
	}
}
