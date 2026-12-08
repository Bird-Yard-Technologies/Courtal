package app.courtal.dev;

import app.courtal.common.mail.Email;
import app.courtal.common.mail.EmailSender;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Local only: sends one email at startup to check the mail setup, for example
 * {@code ./gradlew bootRun --args='--courtal.dev.test-email=you@example.com'}, then open Mailpit.
 */
@Component
@Profile("local")
@ConditionalOnProperty("courtal.dev.test-email")
class TestEmailOnStartup implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(TestEmailOnStartup.class);

    private final EmailSender emails;
    private final String to;

    TestEmailOnStartup(EmailSender emails, @Value("${courtal.dev.test-email}") String to) {
        this.emails = emails;
        this.to = to;
    }

    @Override
    public void run(ApplicationArguments args) {
        emails.send(new Email(to, "Courtal test email", "This email checks that the backend can send mail."));
        log.info("Sent a test email to {}. Open Mailpit at http://localhost:8025", to);
    }
}
