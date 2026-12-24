package app.courtal.whatsapp;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.json.JsonMapper;

/**
 * Guards {@code /api/v1/whatsapp} (decision D30): everything answers 404 while the bot is off, and Meta's messages are
 * read only when {@code X-Hub-Signature-256} matches the raw body. The body is then handed on unchanged.
 */
@Component
class WhatsAppFilter extends OncePerRequestFilter {

    static final String PREFIX = "/api/v1/whatsapp/";
    static final String WEBHOOK = PREFIX + "webhook";

    /** Meta's webhook bodies are a few kilobytes; anything far bigger is not Meta. */
    private static final int MAX_BODY = 512 * 1024;

    private final WhatsAppSettings settings;
    private final JsonMapper json;

    WhatsAppFilter(WhatsAppSettings settings, JsonMapper json) {
        this.settings = settings;
        this.json = json;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().startsWith(PREFIX);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (!settings.on()) {
            problem(response, 404, "not-found", "Not Found", "Nothing exists at this address.");
            return;
        }
        if (!"POST".equals(request.getMethod()) || !WEBHOOK.equals(request.getRequestURI())) {
            chain.doFilter(request, response);
            return;
        }
        byte[] body = request.getInputStream().readNBytes(MAX_BODY + 1);
        if (body.length > MAX_BODY
                || !Signatures.valid(settings.appSecret(), body, request.getHeader("X-Hub-Signature-256"))) {
            problem(response, 401, "bad-signature", "Bad signature", "The signature does not match.");
            return;
        }
        chain.doFilter(new CachedBody(request, body), response);
    }

    private void problem(HttpServletResponse res, int status, String type, String title, String detail)
            throws IOException {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("type", "https://courtal.app/problems/" + type);
        body.put("title", title);
        body.put("status", status);
        body.put("detail", detail);
        res.setStatus(status);
        res.setContentType("application/problem+json");
        res.setCharacterEncoding("UTF-8");
        json.writeValue(res.getOutputStream(), body);
    }

    /** The request with its body already read, so the controller can read it again. */
    static final class CachedBody extends HttpServletRequestWrapper {

        private final byte[] body;

        CachedBody(HttpServletRequest request, byte[] body) {
            super(request);
            this.body = body;
        }

        @Override
        public ServletInputStream getInputStream() {
            ByteArrayInputStream in = new ByteArrayInputStream(body);
            return new ServletInputStream() {
                @Override
                public int read() throws IOException {
                    return in.read();
                }

                @Override
                public int read(byte[] b, int off, int len) throws IOException {
                    return in.read(b, off, len);
                }

                @Override
                public boolean isFinished() {
                    return in.available() == 0;
                }

                @Override
                public boolean isReady() {
                    return true;
                }

                @Override
                public void setReadListener(ReadListener listener) {
                    throw new UnsupportedOperationException();
                }
            };
        }

        @Override
        public BufferedReader getReader() {
            return new BufferedReader(new InputStreamReader(getInputStream(), StandardCharsets.UTF_8));
        }

        @Override
        public int getContentLength() {
            return body.length;
        }

        @Override
        public long getContentLengthLong() {
            return body.length;
        }
    }
}
