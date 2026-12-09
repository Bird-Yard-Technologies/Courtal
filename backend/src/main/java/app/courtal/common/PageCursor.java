package app.courtal.common;

import app.courtal.common.error.ProblemHandler;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;

/**
 * The opaque {@code cursor} of a paged list (api/CONVENTIONS.md): the sort key of the last item on the page plus its
 * id, so new items do not shift later pages. Clients pass it back unchanged.
 */
public record PageCursor(Instant at, UUID id) {

    public String encode() {
        String raw = at.toString() + "|" + id;
        return Base64.getUrlEncoder().withoutPadding().encodeToString(raw.getBytes(StandardCharsets.UTF_8));
    }

    /** {@code null} for the first page; a cursor that does not parse is a 400 on the {@code cursor} field. */
    public static PageCursor decode(String cursor) {
        if (cursor == null || cursor.isBlank()) {
            return null;
        }
        try {
            String raw = new String(Base64.getUrlDecoder().decode(cursor.trim()), StandardCharsets.UTF_8);
            int bar = raw.indexOf('|');
            return new PageCursor(Instant.parse(raw.substring(0, bar)), UUID.fromString(raw.substring(bar + 1)));
        } catch (RuntimeException e) {
            throw ProblemHandler.fieldProblem("cursor", "Start again from the first page.");
        }
    }
}
