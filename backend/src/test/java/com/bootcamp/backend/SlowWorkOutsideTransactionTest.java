package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import com.bootcamp.backend.file.ProfileImageProcessor;
import com.bootcamp.backend.support.Ver18SpringTest;

/**
 * REPORT 18 · 23: 느린 작업(비밀번호 해시 계산 · 비교, 회사 차량 사진 디코딩)은 DB 트랜잭션 밖에서 해야 함
 * (DB 연결이 2개뿐이라 그동안 하나를 붙잡으면 다른 요청이 기다림). 진짜 HTTP + 내장 DB, 해당 부품만 감싸서 확인.
 */
class SlowWorkOutsideTransactionTest extends Ver18SpringTest {

	@MockitoSpyBean
	PasswordEncoder passwordEncoder;
	@MockitoSpyBean
	ProfileImageProcessor imageProcessor;

	private final List<String> insideTransaction = new CopyOnWriteArrayList<>();

	private void record(String what) {
		if (TransactionSynchronizationManager.isActualTransactionActive()) {
			insideTransaction.add(what);
		}
	}

	@BeforeEach
	void watch() {
		insideTransaction.clear();
		doAnswer(inv -> {
			record("encode");
			return inv.callRealMethod();
		}).when(passwordEncoder).encode(any());
		doAnswer(inv -> {
			record("matches");
			return inv.callRealMethod();
		}).when(passwordEncoder).matches(any(), any());
		doAnswer(inv -> {
			record("process");
			return inv.callRealMethod();
		}).when(imageProcessor).process(any());
	}

	@Test
	void 가입과_로그인의_비밀번호_해시는_트랜잭션_밖에서_계산한다() throws Exception {
		String email = "slow-hash-" + System.nanoTime() + "@test.com";
		Res signup = post("/api/auth/signup/personal", "{\"email\":\"" + email + "\",\"password\":\"password123\","
				+ "\"name\":\"해시확인\",\"agreeTerms\":true,\"agreePrivacy\":true}", null);
		assertEquals(201, signup.status(), signup.body());
		assertNotNull(login(email));
		Res wrong = post("/api/auth/login", "{\"email\":\"" + email + "\",\"password\":\"wrong-password\"}", null);
		assertEquals(401, wrong.status(), wrong.body());

		verify(passwordEncoder, atLeastOnce()).encode(any());
		verify(passwordEncoder, atLeast(2)).matches(any(), any());
		assertEquals(List.of(), insideTransaction);
	}

	@Test
	void 회사_차량_사진은_트랜잭션_밖에서_디코딩한다() throws Exception {
		String token = login("hwaju@test.com");
		var bytes = new java.io.ByteArrayOutputStream();
		javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(8, 8, java.awt.image.BufferedImage.TYPE_INT_RGB), "png", bytes);
		String image = "data:image/png;base64," + java.util.Base64.getEncoder().encodeToString(bytes.toByteArray());
		String plate = "경기81바" + (1000 + Math.floorMod(System.nanoTime(), 9000));
		String json = "{\"photoData\":\"" + image + "\",\"plate\":\"" + plate
				+ "\",\"type\":\"CARGO\",\"tonnage\":2.5,\"status\":\"AVAILABLE\"}";

		Res created = post("/api/companies/me/vehicles", json, token);
		assertEquals(201, created.status(), created.body());
		String id = field(created.body(), "id");
		Res updated = request("PUT", "/api/companies/me/vehicles/" + id, json, "Authorization", "Bearer " + token);
		assertEquals(200, updated.status(), updated.body());
		assertEquals(200, get("/api/companies/me/vehicles/" + id + "/image", token).status(), "사진은 그대로 저장됨");

		verify(imageProcessor, times(2)).process(any());
		assertEquals(List.of(), insideTransaction);
	}
}
