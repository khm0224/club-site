package com.bootcamp.backend.user.entity;

import java.time.LocalDateTime;

import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** 회사 정보 - companies */
@Entity
@Table(name = "companies")
@EntityListeners(AuditingEntityListener.class)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Company {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long companyId;

	@Column(nullable = false, length = 150)
	private String companyName;

	@Column(nullable = false, unique = true, length = 20)
	private String businessNumber;

	@Column(length = 100)
	private String representativeName;

	@Column(length = 20)
	private String phone;

	@Column(length = 255)
	private String address;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private CompanyType companyType;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private CompanyStatus status;

	@CreatedDate
	private LocalDateTime createdAt;

	@Builder
	private Company(String companyName, String businessNumber, String representativeName, String phone, String address) {
		this.companyName = companyName;
		this.businessNumber = businessNumber;
		this.representativeName = representativeName;
		this.phone = phone;
		this.address = address;
		this.companyType = CompanyType.SHIPPER;
		this.status = CompanyStatus.ACTIVE;
	}
}
