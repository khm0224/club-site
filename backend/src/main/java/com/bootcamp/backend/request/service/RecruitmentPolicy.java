package com.bootcamp.backend.request.service;

import java.time.LocalDateTime;

/** Automatic urgency changes recruitment priority, never the agreed fare. */
public final class RecruitmentPolicy {
    public static final int URGENT_HOURS = 12;

    private RecruitmentPolicy() {}

    public static boolean urgent(LocalDateTime pickupAt, LocalDateTime now) {
        return pickupAt != null && pickupAt.isAfter(now) && !pickupAt.isAfter(now.plusHours(URGENT_HOURS));
    }
}
