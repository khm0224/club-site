package com.bootcamp.backend.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.*;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/**")
                .allowedOrigins("http://localhost:5173")
                .allowedMethods("GET", "POST", "PUT", "DELETE", "PATCH");
    }

    // 올린 파일은 웹으로 바로 열리는 폴더가 아니라 /api/files/… 로 서버가 권한을 확인하고 내려 줌 (3차 A1, 02_보안 SD1).
    // 예전 /uploads/** 고정 경로(C:/upload/clubsite)는 지움
}