package com.bootcamp.backend;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import com.bootcamp.backend.config.DataInitializer;

/**
 * 더미 데이터 넣기 (회사 2, 기사 3, 차량 3, 운송 요청 7건)
 * 실행: 이 파일 우클릭 → Run As → JUnit Test
 *
 * - 연결된 DB(기본값: 팀 Supabase)에 실제로 저장됩니다. → @Transactional 을 붙이지 않습니다 (붙이면 롤백됨)
 * - JUnit 실행 설정의 Environment 탭에도 DB_PASSWORD 를 넣어야 합니다.
 * - 이미 들어가 있으면 건너뛰므로 여러 번 실행해도 중복되지 않습니다.
 * - 계정 비밀번호는 모두 test1234!
 */
@SpringBootTest
class DummyDataTest {

	@Autowired
	private DataInitializer dataInitializer;

	@Test
	void insertDummyData() {
		dataInitializer.insertSampleData();
	}
}
