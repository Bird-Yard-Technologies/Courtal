package app.courtal.user;

import java.util.UUID;

/**
 * Published right before an account is deleted, in the same transaction, for what the person leaves behind: the games
 * they organise (COURTAL-363). The account still exists for whoever listens.
 */
public record AccountDeleting(UUID userId) {}
