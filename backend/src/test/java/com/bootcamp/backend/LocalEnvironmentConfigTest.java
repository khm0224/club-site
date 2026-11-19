package com.bootcamp.backend;

import static org.junit.jupiter.api.Assertions.*;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/** Load real application.properties without starting the DB, web server or external APIs. */
class LocalEnvironmentConfigTest {
    @TempDir Path workspace;

    private ApplicationContextRunner runner(Path backend) {
        return new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withPropertyValues("spring.config.location=classpath:/application.properties",
                "app.backend-dir=" + backend.toAbsolutePath().toString().replace('\\', '/'));
    }

    @Test
    void backendFileIsLoadedAndSiblingFilesAreNotImported() throws Exception {
        Path backend = Files.createDirectories(workspace.resolve("backend"));
        Files.writeString(backend.resolve(".env"), "KAKAO_REST_API_KEY=test-backend-key\n");
        Files.writeString(workspace.resolve(".env"), "ROOT_CONFIG_MARKER=unexpected\n");
        Path frontend = Files.createDirectories(workspace.resolve("frontend"));
        Files.writeString(frontend.resolve(".env.local"), "FRONTEND_CONFIG_MARKER=unexpected\n");
        runner(backend).run(context -> {
            assertNull(context.getStartupFailure());
            assertEquals("test-backend-key", context.getEnvironment().getProperty("KAKAO_REST_API_KEY"));
            assertNull(context.getEnvironment().getProperty("ROOT_CONFIG_MARKER"));
            assertNull(context.getEnvironment().getProperty("FRONTEND_CONFIG_MARKER"));
        });
    }

    @Test
    void processSettingOverridesLocalFile() throws Exception {
        Path backend = Files.createDirectories(workspace.resolve("backend"));
        Files.writeString(backend.resolve(".env"), "KAKAO_REST_API_KEY=test-local-key\n");
        runner(backend).withSystemProperties("KAKAO_REST_API_KEY=test-process-key").run(context -> {
            assertNull(context.getStartupFailure());
            assertEquals("test-process-key", context.getEnvironment().getProperty("KAKAO_REST_API_KEY"));
        });
    }

    @Test
    void missingPersonalFileDoesNotPreventConfigLoading() {
        runner(workspace.resolve("missing-backend")).run(context -> assertNull(context.getStartupFailure()));
    }

    @Test
    void rootAndBackendLaunchesLoadSameFileWithoutRootSecrets() throws Exception {
        Path backend = Files.createDirectories(workspace.resolve("backend"));
        Files.writeString(backend.resolve("build.gradle"), "// backend marker\n");
        Files.writeString(backend.resolve(".env"), "KAKAO_REST_API_KEY=test-backend-key\n");
        Files.writeString(workspace.resolve(".env"), "KAKAO_REST_API_KEY=wrong-root-key\n");
        for (Path cwd : java.util.List.of(workspace, backend)) {
            Path selected = BackendApplication.backendDirectory(cwd);
            assertEquals(backend, selected);
            runner(selected).run(context -> {
                assertNull(context.getStartupFailure());
                assertEquals("test-backend-key",context.getEnvironment().getProperty("KAKAO_REST_API_KEY"));
            });
        }
    }
}
