package app.courtal.game;

import java.security.SecureRandom;

/**
 * Invite codes such as {@code 7KQ2WD}: random, from characters that cannot be confused when read aloud or typed (no
 * 0/O, 1/I/L). Six characters give about 887 million codes, which with rate limiting makes guessing a private game's
 * code impractical.
 */
public final class InviteCodes {

    static final String ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    static final int LENGTH = 6;
    private static final SecureRandom RANDOM = new SecureRandom();

    private InviteCodes() {}

    public static String next() {
        StringBuilder code = new StringBuilder(LENGTH);
        for (int i = 0; i < LENGTH; i++) {
            code.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        }
        return code.toString();
    }
}
