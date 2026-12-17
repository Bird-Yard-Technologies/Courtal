package app.courtal.auth;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.common.mail.Email;
import app.courtal.user.Language;
import app.courtal.user.User;
import org.junit.jupiter.api.Test;

/** The email with the confirmation link, in both languages, follows the copy rules (AGENTS.md section 4). */
class EmailConfirmationMessageTest {

    static final String LINK = "https://courtal.test/confirm-email?token=ec_abc";

    @Test
    void englishAccountsGetItInEnglish() {
        Email email = EmailConfirmationService.message(new User("Ana@Example.com", "Ana", Language.en), LINK);

        assertThat(email.to()).isEqualTo("ana@example.com");
        assertThat(email.subject()).isEqualTo("Confirm your email for Courtal");
        assertThat(email.text())
                .startsWith("Hi Ana,\n\n")
                .contains("It works once, for one hour.")
                .contains("\n\n" + LINK + "\n\n")
                .endsWith("\n\nCourtal");
        assertFollowsTheCopyRules(email);
    }

    @Test
    void romanianAccountsGetItInRomanian() {
        Email email = EmailConfirmationService.message(new User("ioana@example.com", "Ioana", Language.ro), LINK);

        assertThat(email.subject()).isEqualTo("Confirmă adresa de email pentru Courtal");
        assertThat(email.text())
                .startsWith("Salut, Ioana,\n\n")
                .contains("Funcționează o singură dată, timp de o oră.")
                .contains("\n\n" + LINK + "\n\n")
                .endsWith("\n\nCourtal");
        assertFollowsTheCopyRules(email);
    }

    @Test
    void theLinkToANewAddressGoesThereInBothLanguages() {
        for (Language language : Language.values()) {
            Email email = EmailConfirmationService.changeMessage(
                    new User("old@example.com", "Ana", language), "new@example.com", LINK);

            assertThat(email.to()).isEqualTo("new@example.com");
            assertThat(email.text()).contains("\n\n" + LINK + "\n\n").endsWith("\n\nCourtal");
            assertFollowsTheCopyRules(email);
        }
    }

    @Test
    void theNoticeGoesToTheOldAddressInBothLanguages() {
        for (Language language : Language.values()) {
            Email email = EmailConfirmationService.noticeMessage(new User("old@example.com", "Ana", language));

            assertThat(email.to()).isEqualTo("old@example.com");
            assertThat(email.text()).doesNotContain("http").endsWith("\n\nCourtal");
            assertFollowsTheCopyRules(email);
        }
    }

    static void assertFollowsTheCopyRules(Email email) {
        for (String text : new String[] {email.subject(), email.text()}) {
            assertThat(text).doesNotContain("!", "·", "—", "–");
        }
    }
}
