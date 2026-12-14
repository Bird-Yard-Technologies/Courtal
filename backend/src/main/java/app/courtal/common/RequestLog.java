package app.courtal.common;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerMapping;

/**
 * A request id across a call (COURTAL-102): taken from {@code X-Request-Id} when Caddy or a client sends a safe one,
 * otherwise made here. It is in every log line of the call (MDC {@code requestId}) and sent back in the response. After
 * the call, one line says the method, route, status and time, never the query string, headers or body. Health checks
 * are not logged.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestLog extends OncePerRequestFilter {

    public static final String HEADER = "X-Request-Id";
    public static final String MDC_KEY = "requestId";

    private static final Logger log = LoggerFactory.getLogger(RequestLog.class);
    private static final Pattern SAFE_ID = Pattern.compile("[A-Za-z0-9._-]{1,64}");
    private static final Pattern HAS_DIGIT = Pattern.compile("(?=.*\\d).{4,}");

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String given = request.getHeader(HEADER);
        String id = given != null && SAFE_ID.matcher(given).matches()
                ? given
                : UUID.randomUUID().toString();
        MDC.put(MDC_KEY, id);
        response.setHeader(HEADER, id);
        long start = System.nanoTime();
        try {
            chain.doFilter(request, response);
        } finally {
            if (!request.getRequestURI().startsWith("/actuator")) {
                log.atInfo()
                        .addKeyValue("method", request.getMethod())
                        .addKeyValue("route", route(request))
                        .addKeyValue("status", response.getStatus())
                        .addKeyValue("durationMs", (System.nanoTime() - start) / 1_000_000)
                        .log("{} {} {}", request.getMethod(), route(request), response.getStatus());
            }
            MDC.remove(MDC_KEY);
        }
    }

    /**
     * The route that answered, such as {@code /api/v1/invites/{code}}, so ids and invite codes stay out of the logs.
     * Without one (a 401 before routing, a 404), each path segment of 4 or more characters with a digit in it, such as an id or an invite code, is
     * replaced by {@code {x}}; {@code v1} stays.
     */
    static String route(HttpServletRequest request) {
        Object pattern = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        if (pattern instanceof String p && !p.equals("/**")) {
            return p;
        }
        StringBuilder out = new StringBuilder();
        for (String segment : request.getRequestURI().split("/", -1)) {
            if (!out.isEmpty() || !segment.isEmpty()) {
                out.append('/');
            }
            out.append(HAS_DIGIT.matcher(segment).matches() ? "{x}" : segment);
        }
        return out.isEmpty() ? "/" : out.toString();
    }
}
