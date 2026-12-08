package app.courtal.common.error;

import java.net.URI;
import org.springframework.http.HttpStatus;

/** An error the API reports on purpose, as problem+json with a specific type. */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final URI type;
    private final String title;
    private final Long retryAfterSeconds;

    public ApiException(HttpStatus status, String type, String title, String detail) {
        this(status, type, title, detail, null);
    }

    public ApiException(HttpStatus status, String type, String title, String detail, Long retryAfterSeconds) {
        super(detail);
        this.status = status;
        this.type = URI.create(ProblemTypes.BASE + type);
        this.title = title;
        this.retryAfterSeconds = retryAfterSeconds;
    }

    public HttpStatus status() {
        return status;
    }

    public URI type() {
        return type;
    }

    public String title() {
        return title;
    }

    public Long retryAfterSeconds() {
        return retryAfterSeconds;
    }

    public static ApiException notImplemented(String what) {
        return new ApiException(
                HttpStatus.NOT_IMPLEMENTED, "not-implemented", "Not available yet", what + " is not available yet.");
    }
}
