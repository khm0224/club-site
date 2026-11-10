package com.bootcamp.backend.verification.entity;

/** 서류 종류 (chk_verification_documents_document_type) */
public enum DocumentType {
	DRIVER_LICENSE, // 운전면허증
	FREIGHT_CERTIFICATE, // 화물운송 종사 자격증
	BUSINESS_REGISTRATION, // 사업자등록증
	TRANSPORT_LICENSE, // 운송사업 허가증
	VEHICLE_REGISTRATION, // 자동차 등록증
	INSURANCE, // 보험 증권
	INSPECTION, // 정기검사 증명
	OTHER // 기타
}
