package com.bootcamp.backend.verification.entity;

/** 서류가 누구 것인지 (chk_verification_documents_target_type). 값에 맞는 연결 칸 1개만 채움 (chk_document_target) */
public enum DocumentTargetType {
	DRIVER, // driver_id
	VEHICLE, // vehicle_id
	COMPANY // company_id
}
