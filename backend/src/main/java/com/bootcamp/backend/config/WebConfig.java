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

    // 보안 14-12: 예전 /uploads/** (PC 폴더를 권한 검사 없이 그대로 내려 주던 길)는 없앰.
    // 올린 사진은 /api/files/** 와 /api/companies/me/vehicles/{id}/image 가 권한 · 파일 이름을 확인한 뒤 내려 줌
}