package app.courtal.common.error;

import java.net.URI;

/** The problem types the API returns in the {@code type} field of problem+json. */
public final class ProblemTypes {

    public static final String BASE = "https://courtal.app/problems/";

    public static final URI VALIDATION = URI.create(BASE + "validation");
    public static final URI NOT_FOUND = URI.create(BASE + "not-found");
    public static final URI INTERNAL = URI.create(BASE + "internal");

    private ProblemTypes() {}

    /** A type derived from an HTTP status, for errors without a more specific type. */
    public static URI forStatus(int status) {
        return switch (status) {
            case 400 -> URI.create(BASE + "bad-request");
            case 401 -> URI.create(BASE + "unauthorized");
            case 403 -> URI.create(BASE + "forbidden");
            case 404 -> NOT_FOUND;
            case 405 -> URI.create(BASE + "method-not-allowed");
            case 409 -> URI.create(BASE + "conflict");
            case 415 -> URI.create(BASE + "unsupported-media-type");
            case 429 -> URI.create(BASE + "too-many-requests");
            default -> status >= 500 ? INTERNAL : URI.create(BASE + "http-" + status);
        };
    }
}
