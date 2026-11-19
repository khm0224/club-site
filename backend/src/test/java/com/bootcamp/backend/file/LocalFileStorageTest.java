package com.bootcamp.backend.file;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** 3차 A1 · 02 SD1: PC 폴더 저장 창구. 맥 · 윈도우 모두 같은 결과여야 함 (경로는 Path 로만) */
class LocalFileStorageTest {

	@TempDir
	Path dir;

	@Test
	void 저장_읽기_삭제() throws Exception {
		LocalFileStorage storage = new LocalFileStorage(dir.toString());
		byte[] data = { 1, 2, 3, 4 };

		String key = storage.save("profile", data, "jpg");
		assertTrue(key.matches("profile/[0-9a-f]{32}\\.jpg"), "서버가 만든 무작위 이름: " + key);
		assertTrue(Files.isRegularFile(dir.resolve("profile").resolve(key.substring("profile/".length()))));
		assertArrayEquals(data, storage.read(key).orElseThrow());

		assertTrue(storage.delete(key));
		assertFalse(storage.delete(key), "이미 지웠으면 false");
		assertTrue(storage.read(key).isEmpty());
	}

	@Test
	void 같은_사진을_두_번_올려도_이름이_다르다() {
		LocalFileStorage storage = new LocalFileStorage(dir.toString());
		assertFalse(storage.save("profile", new byte[] { 1 }, "png")
				.equals(storage.save("profile", new byte[] { 1 }, "png")));
	}

	@Test
	void 저장_폴더_밖을_가리키는_key는_무시() throws Exception {
		LocalFileStorage storage = new LocalFileStorage(dir.resolve("uploads").toString());
		Files.writeString(dir.resolve("secret.txt"), "비밀");
		for (String key : new String[] { "../secret.txt", "profile/../../secret.txt", "/etc/passwd",
				"C:\\Windows\\win.ini", "profile\\..\\..\\secret.txt", "PROFILE/0123456789abcdef0123456789abcdef.jpg",
				"profile/0123456789abcdef0123456789abcdef.exe", "", null }) {
			assertTrue(storage.read(key).isEmpty(), "읽기 거절: " + key);
			assertFalse(storage.delete(key), "삭제 거절: " + key);
		}
		assertTrue(Files.exists(dir.resolve("secret.txt")));
	}

	@Test
	void 분류_확장자가_이상하면_저장_안_함() {
		LocalFileStorage storage = new LocalFileStorage(dir.toString());
		assertThrows(IllegalArgumentException.class, () -> storage.save("../x", new byte[] { 1 }, "jpg"));
		assertThrows(IllegalArgumentException.class, () -> storage.save("profile", new byte[] { 1 }, "exe"));
		assertThrows(IllegalArgumentException.class, () -> storage.save("Profile", new byte[] { 1 }, "jpg"));
	}

	@Test
	void 폴더가_없으면_만든다() {
		Path nested = dir.resolve("a").resolve("b");
		LocalFileStorage storage = new LocalFileStorage(nested.toString());
		String key = storage.save("profile", new byte[] { 9 }, "jpg");
		assertEquals(nested.toAbsolutePath().normalize(), storage.root());
		assertTrue(storage.read(key).isPresent());
	}
}
