package com.bootcamp.backend.file;

import java.util.Optional;

/**
 * 파일 저장 창구 (3차 A1, 02 SD1). 저장 위치가 바뀌어도(PC 폴더 → Supabase Storage 등) 이 인터페이스만 새로 구현하면 됨.
 * key = 서버가 만든 저장 식별자 "분류/무작위32자.확장자" (예: profile/3f2a....jpg). 사용자 글자는 key 에 들어가지 않음.
 * DB 의 drivers.profile_image_path 에는 경로가 아니라 이 key 를 저장.
 */
public interface FileStorage {

	/** 새 파일 저장. category = 영어 소문자 분류 (profile 등), extension = jpg · png. 만든 key 를 돌려줌 */
	String save(String category, byte[] bytes, String extension);

	/** key 의 파일 내용. 없거나 key 모양이 잘못됐으면 empty */
	Optional<byte[]> read(String key);

	/** key 의 파일 삭제. 없으면 아무 일도 안 함 (true = 실제로 지움) */
	boolean delete(String key);
}
