package app.courtal.auth;

import app.courtal.common.error.ProblemHandler;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/** At least 10 characters, at most 128, and not a common or trivial password. */
@Component
public class PasswordPolicy {

    public static final int MIN_LENGTH = 10;
    public static final int MAX_LENGTH = 128;

    private final Set<String> common = new HashSet<>();

    public PasswordPolicy() {
        try (BufferedReader in = new BufferedReader(new InputStreamReader(
                new ClassPathResource("auth/common-passwords.txt").getInputStream(), StandardCharsets.UTF_8))) {
            in.lines()
                    .map(String::trim)
                    .filter(l -> !l.isEmpty() && !l.startsWith("#"))
                    .forEach(l -> common.add(l.toLowerCase(Locale.ROOT)));
        } catch (IOException e) {
            throw new IllegalStateException("Cannot read the common password list", e);
        }
    }

    /** Throws a validation problem on {@code field} if the password is not acceptable. */
    public void check(String field, String password, String email) {
        if (password == null || password.length() < MIN_LENGTH) {
            throw ProblemHandler.fieldProblem(field, "Use at least " + MIN_LENGTH + " characters.");
        }
        if (password.length() > MAX_LENGTH) {
            throw ProblemHandler.fieldProblem(field, "Use at most " + MAX_LENGTH + " characters.");
        }
        String lower = password.toLowerCase(Locale.ROOT);
        String localPart = email == null ? "" : email.toLowerCase(Locale.ROOT).split("@")[0];
        if (common.contains(lower)
                || lower.chars().distinct().count() <= 2
                || isSequence(lower)
                || (!localPart.isEmpty() && lower.contains(localPart))) {
            throw ProblemHandler.fieldProblem(field, "This password is too easy to guess. Choose another one.");
        }
    }

    /** "1234567890", "abcdefghij", "0987654321": each character one step from the last, digits wrapping 9 to 0. */
    private static boolean isSequence(String s) {
        int up = 0;
        int down = 0;
        for (int i = 1; i < s.length(); i++) {
            char prev = s.charAt(i - 1);
            char cur = s.charAt(i);
            if (cur - prev == 1 || (prev == '9' && cur == '0')) up++;
            if (prev - cur == 1 || (prev == '0' && cur == '9')) down++;
        }
        return up == s.length() - 1 || down == s.length() - 1;
    }
}
