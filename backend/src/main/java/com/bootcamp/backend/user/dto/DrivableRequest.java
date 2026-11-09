package com.bootcamp.backend.user.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor
public class DrivableRequest {

	@NotNull(message = "배차 가능 여부를 선택해 주세요.")
	private Boolean drivable;
}
