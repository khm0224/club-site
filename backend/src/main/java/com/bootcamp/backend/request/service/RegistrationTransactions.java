package com.bootcamp.backend.request.service;

import java.util.function.Supplier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Separate proxy: external API calls must happen between, never inside, these units. */
@Service
public class RegistrationTransactions {
    @Transactional(readOnly = true)
    public <T> T read(Supplier<T> action) {
        return action.get();
    }

    @Transactional
    public <T> T write(Supplier<T> action) {
        return action.get();
    }
}
