package com.bootcamp.backend.common.security;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import com.bootcamp.backend.user.repository.UserRepository;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;

class AuthFailureReasonTest {
    @Test void expiryAndInvalidSignatureHaveDistinctReasonsWithoutLeakingToken() throws Exception {
        for (String reason : java.util.List.of("TOKEN_EXPIRED","INVALID_TOKEN")) {
            var jwt=mock(JwtProvider.class);
            var users=mock(UserRepository.class);
            var cookie=mock(AuthCookie.class);
            var chain=mock(FilterChain.class);
            when(jwt.parse("private-test-token")).thenThrow(reason.equals("TOKEN_EXPIRED")
                ? mock(ExpiredJwtException.class) : new JwtException("invalid"));
            var request=new MockHttpServletRequest("GET","/api/users/me");
            request.addHeader("Authorization","Bearer private-test-token");
            var response=new MockHttpServletResponse();
            new JwtAuthFilter(jwt,users,cookie).doFilter(request,response,chain);
            assertEquals(401,response.getStatus());
            assertTrue(response.getContentAsString().contains(reason));
            assertFalse(response.getContentAsString().contains("private-test-token"));
            verifyNoInteractions(chain,users);
        }
    }
}
