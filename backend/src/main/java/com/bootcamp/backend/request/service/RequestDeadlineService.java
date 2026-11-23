package com.bootcamp.backend.request.service;

import java.time.LocalDateTime;

import org.springframework.stereotype.Service;
import com.bootcamp.backend.request.repository.ShipmentRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Service
@Slf4j
@RequiredArgsConstructor
public class RequestDeadlineService {
    private final ShipmentRepository shipments;
    private final RequestDeadlineTransition transition;

    public record Result(int cancelled, int failed) {}

    /** Each request commits independently; retries cannot duplicate history or notifications. */
    public Result cancelDue(LocalDateTime now) {
        int cancelled = 0, failed = 0;
        for (Long id : shipments.findRecruitmentDeadlineIds(now)) {
            try {
                if (transition.cancelIfDue(id, now)) cancelled++;
            } catch (RuntimeException error) {
                failed++;
                log.warn("요청 {} 모집 마감 처리 실패", id, error);
            }
        }
        return new Result(cancelled, failed);
    }
}
