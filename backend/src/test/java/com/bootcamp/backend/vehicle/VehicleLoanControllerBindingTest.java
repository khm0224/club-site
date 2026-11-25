package com.bootcamp.backend.vehicle;

import static org.junit.jupiter.api.Assertions.*;
import java.lang.reflect.Method;
import java.lang.reflect.Constructor;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.core.MethodParameter;
import org.springframework.core.ParameterNameDiscoverer;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.bind.support.DefaultDataBinderFactory;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.mvc.method.annotation.PathVariableMethodArgumentResolver;
import com.bootcamp.backend.common.security.LoginUser;
import com.bootcamp.backend.vehicle.controller.VehicleLoanController;

class VehicleLoanControllerBindingTest {
    private Object bind(Method method,int index) throws Exception {
        var parameter=new MethodParameter(method,index);
        // Ignore compiler metadata: simulate an IDE build without -parameters.
        parameter.initParameterNameDiscovery(new ParameterNameDiscoverer() {
            public String[] getParameterNames(Method ignored) { return null; }
            public String[] getParameterNames(Constructor<?> ignored) { return null; }
        });
        assertNull(parameter.getParameterName());
        var request=new MockHttpServletRequest();
        request.setAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE,Map.of("id","79","action","confirm"));
        return new PathVariableMethodArgumentResolver().resolveArgument(parameter,null,
            new ServletWebRequest(request),new DefaultDataBinderFactory(null));
    }
    @Test void lookupBindsRequestNumberWithoutCompilerParameterMetadata() throws Exception {
        var method=VehicleLoanController.class.getMethod("view",LoginUser.class,Long.class);
        assertEquals(79L,bind(method,1));
    }
    @Test void returnActionsBindRequestNumberAndActionWithoutCompilerParameterMetadata() throws Exception {
        var method=VehicleLoanController.class.getMethod("action",LoginUser.class,Long.class,String.class,VehicleLoanController.Action.class);
        assertEquals(79L,bind(method,1));
        assertEquals("confirm",bind(method,2));
    }
}
