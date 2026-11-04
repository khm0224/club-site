package com.bootcamp.backend.entity;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootTest
public class test1 {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    // Supabase의 더미 테이블(dummy_test) 삭제 - 데이터와 테이블 모두 제거됨
    //@Test
    void dropDummyTable() {
        jdbcTemplate.execute("DROP TABLE IF EXISTS dummy_test");
        System.out.println("dummy_test 테이블 삭제 완료");
    }
}
