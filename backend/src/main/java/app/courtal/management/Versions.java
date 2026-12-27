package app.courtal.management;

import app.courtal.common.error.ApiException;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.http.HttpStatus;

/**
 * So that two admins with the same page open do not undo each other's change (COURTAL-376): what is read carries a
 * version, and is saved only while it still has it.
 */
final class Versions {

    private Versions() {}

    /** The same for the same state, and another when anything about it changed. */
    static String of(Object state) {
        return UUID.nameUUIDFromBytes(state.toString().getBytes(StandardCharsets.UTF_8))
                .toString();
    }

    /** Refuses a change to something that is no longer as it was read. {@code null} replaces it whatever it is now. */
    static void check(String read, String now, String code) {
        if (read != null && !read.equals(now)) {
            throw new ApiException(
                    HttpStatus.CONFLICT, code, "Changed meanwhile", "Someone else changed this in the meantime.");
        }
    }
}
