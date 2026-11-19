package com.bootcamp.backend.file;

import java.util.Optional;

/**
 * 올린 파일을 저장 · 읽기 · 지우는 하나의 창구 (3차 A1, 02_보안 SD1).
 * 저장 위치가 바뀌어도(서버 폴더 → Supabase Storage 등) 나머지 코드는 그대로 두려고 감쌈. 인증 쪽 MockVerifiers 와 같은 방식.
 *
 * key 는 항상 서버가 만든 값 (예: "profile/3f2a….jpg"). 사용자가 보낸 글자(파일 이름 · 경로)를 key 에 붙이지 않음.
 * 구현은 key 가 저장 폴더 밖을 가리키면 거절해야 함.
 */
public interface FileStorage {

	/** 저장 (같은 key 면 덮어씀). 실패하면 예외 */
	void save(String key, byte[] bytes);

	/** 읽기. 없으면 비어 있음 */
	Optional<byte[]> read(String key);

	/** 지우기. 없어도 조용히 통과 */
	void delete(String key);
}
