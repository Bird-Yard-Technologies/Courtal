package app.courtal.activity;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.UUID;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Every API request of a signed-in user counts as activity for the day (COURTAL-256). */
@Configuration(proxyBeanMethods = false)
class ActivityInterceptor implements HandlerInterceptor, WebMvcConfigurer {

    private final ActivityRecorder recorder;

    ActivityInterceptor(ActivityRecorder recorder) {
        this.recorder = recorder;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).addPathPatterns("/api/**");
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof JwtAuthenticationToken jwt) {
            try {
                recorder.seen(UUID.fromString(jwt.getToken().getSubject()));
            } catch (IllegalArgumentException ignored) {
                // Not a user's token: nothing to count.
            }
        }
        return true;
    }
}
