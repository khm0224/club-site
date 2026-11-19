package com.bootcamp.backend.file;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** 서버 폴더 저장 (3차 A1, 02_보안 SD1 ④): key 는 서버가 만든 값만, 저장 폴더 밖으로 못 나감, 반쯤 쓴 파일이 안 남음 */
class LocalFileStorageTest {

	@TempDir
	Path dir;

	private LocalFileStorage storage() {
		return new LocalFileStorage(dir.toString());
	}

	@Test
	void 저장하고_읽고_지운다() {
		LocalFileStorage s = storage();
		byte[] a = { 1, 2, 3 };
		s.save("profile/abc.jpg", a);
		assertArrayEquals(a, s.read("profile/abc.jpg").orElseThrow());
		assertTrue(Files.isRegularFile(dir.resolve("profile/abc.jpg")), "폴더 안에 생김");

		s.save("profile/abc.jpg", new byte[] { 9 }); // 같은 key 면 덮어씀
		assertArrayEquals(new byte[] { 9 }, s.read("profile/abc.jpg").orElseThrow());

		s.delete("profile/abc.jpg");
		assertTrue(s.read("profile/abc.jpg").isEmpty());
		s.delete("profile/abc.jpg"); // 없어도 조용히 통과
	}

	@Test
	void 없는_파일은_비어_있다() {
		assertTrue(storage().read("profile/none.jpg").isEmpty());
	}

	@Test
	void 저장하고_나면_임시_파일이_남지_않는다() throws IOException {
		storage().save("profile/x.jpg", new byte[] { 1 });
		try (Stream<Path> files = Files.list(dir.resolve("profile"))) {
			List<String> names = files.map(p -> p.getFileName().toString()).toList();
			assertEquals(List.of("x.jpg"), names);
		}
	}

	@Test
	void 저장_폴더_밖을_가리키는_key는_거절한다() throws IOException {
		LocalFileStorage s = storage();
		for (String bad : new String[] { "../evil.jpg", "profile/../../evil.jpg", "/etc/passwd", "C:/Windows/x.jpg", "a\\b.jpg", "", "profile//x.jpg",
				"profile/", ".hidden", "profile/.hidden", "Profile/Upper.jpg", "profile/a b.jpg", "profile/한글.jpg", "profile/..", "..", "." }) {
			String key = bad;
			assertThrows(IllegalArgumentException.class, () -> s.save(key, new byte[] { 1 }), "저장 거절: " + key);
			assertThrows(IllegalArgumentException.class, () -> s.read(key), "읽기 거절: " + key);
			assertThrows(IllegalArgumentException.class, () -> s.delete(key), "삭제 거절: " + key);
		}
		assertThrows(IllegalArgumentException.class, () -> s.save(null, new byte[] { 1 }));
		// 폴더 밖에 아무것도 안 생김
		Path parent = dir.getParent();
		assertFalse(Files.exists(parent.resolve("evil.jpg")));
		try (Stream<Path> files = Files.walk(dir)) {
			assertEquals(0, files.filter(Files::isRegularFile).count());
		}
	}

	@Test
	void 서버가_만드는_모양의_key는_통과한다() {
		LocalFileStorage s = storage();
		s.save("profile/3f2a9c1e-0b7d-4c55-9a11-7d3e2f9a8b10.jpg", new byte[] { 1 });
		assertTrue(s.read("profile/3f2a9c1e-0b7d-4c55-9a11-7d3e2f9a8b10.jpg").isPresent());
	}
}
