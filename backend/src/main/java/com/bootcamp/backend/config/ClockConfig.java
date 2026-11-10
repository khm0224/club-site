package com.bootcamp.backend.config;

import java.time.Clock;
import java.time.ZoneId;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** "지금 · 오늘" 기준 시계 (서울). 상차 시각 지남(M1) · 면허 만료(M2) 검사가 씀. 테스트는 Clock.fixed 로 바꿔 끼움 */
@Configuration
public class ClockConfig {

	@Bean
	public Clock clock() {
		return Clock.system(ZoneId.of("Asia/Seoul"));
	}
}
