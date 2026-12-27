package app.courtal.management;

import java.util.Optional;
import java.util.UUID;

/** The WhatsApp number a player linked to their account (COURTAL-273), which is how a venue knows its customers. */
public interface LinkedPhones {

    /** The account's number in E.164, with the plus; never for an answer of the API. */
    Optional<String> numberOf(UUID userId);
}
