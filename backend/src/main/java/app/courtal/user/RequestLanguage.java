package app.courtal.user;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Locale;
import java.util.Optional;
import java.util.function.Supplier;
import org.springframework.http.HttpHeaders;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * The language of the screen that asks, from {@code Accept-Language} (COURTAL-321). The website sends the language of
 * its page, which can differ from the account's: titles such as "Tennis doubles" follow the page they are on. Emails and
 * notifications follow the account.
 */
public final class RequestLanguage {

    private RequestLanguage() {}

    /** The asking screen's language, or the account's when the request names none or there is no request. */
    public static Language or(Supplier<Language> account) {
        return current().orElseGet(account);
    }

    private static Optional<Language> current() {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes) {
            HttpServletRequest request = attributes.getRequest();
            return named(request.getHeader(HttpHeaders.ACCEPT_LANGUAGE));
        }
        return Optional.empty();
    }

    /** Romanian when that is the first language of the header, otherwise English (decision D4). */
    static Optional<Language> named(String acceptLanguage) {
        if (acceptLanguage == null || acceptLanguage.isBlank() || acceptLanguage.startsWith("*")) {
            return Optional.empty();
        }
        String first = acceptLanguage.split(",")[0].strip().toLowerCase(Locale.ROOT);
        return Optional.of(first.startsWith("ro") ? Language.ro : Language.en);
    }
}
