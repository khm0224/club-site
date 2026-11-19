package com.bootcamp.backend;

import java.util.TimeZone;
import java.util.Map;
import java.nio.file.Files;
import java.nio.file.Path;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling // P5-2 정기 배송 자동 생성
public class BackendApplication {

	public static void main(String[] args) {
		TimeZone.setDefault(TimeZone.getTimeZone("Asia/Seoul"));
        var app = new SpringApplication(BackendApplication.class);
        app.setDefaultProperties(Map.of("app.backend-dir",
            backendDirectory(Path.of("")).toString().replace('\\', '/')));
        app.run(args);
	}

    /** IDE runs from backend; shell/JAR may run from the repo root. Root .env is never selected. */
    static Path backendDirectory(Path workingDirectory) {
        Path cwd = workingDirectory.toAbsolutePath().normalize();
        if (cwd.getFileName() != null && cwd.getFileName().toString().equals("backend")
                && Files.isRegularFile(cwd.resolve("build.gradle"))) return cwd;
        return cwd.resolve("backend");
    }
}
