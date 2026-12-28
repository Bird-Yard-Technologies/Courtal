package app.courtal.management;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.user.Language;
import app.courtal.user.SignInProvider;
import app.courtal.user.User;
import org.junit.jupiter.api.Test;

/** What a new venue admin reads (COURTAL-379): every address in it is the calendar's. */
class VenueAdminEmailsTest {

    private static final String CALENDAR = "https://management.courtal.test";

    private static User user(Language language, SignInProvider provider) {
        User user = new User("mihai@example.com", "Mihai", language);
        user.addIdentity(provider, "mihai@example.com");
        return user;
    }

    @Test
    void anInvitationLeadsToTheCalendar() {
        String link = CALENDAR + "/reset-password?token=pr_1";
        for (Language language : new Language[] {Language.ro, Language.en}) {
            String text = VenueAdmins.message(user(language, SignInProvider.email), "Baza Test", link, CALENDAR)
                    .text();
            assertThat(text).contains(link).contains(" " + CALENDAR + " ").doesNotContain("courtal.ro");
        }
    }

    @Test
    void anAccountThatWasThereHearsWhereToSignIn() {
        String text = VenueAdmins.linked(user(Language.ro, SignInProvider.email), "Baza Test", CALENDAR)
                .text();
        assertThat(text)
                .contains("Intră pe " + CALENDAR + " cu acest email și parola ta de Courtal.")
                .doesNotContain("Google")
                .doesNotContain("token");
        assertThat(VenueAdmins.linked(user(Language.ro, SignInProvider.google), "Baza Test", CALENDAR)
                        .text())
                .contains("setează întâi o parolă");
        assertThat(VenueAdmins.linked(user(Language.en, SignInProvider.google), "Baza Test", CALENDAR)
                        .text())
                .contains("set a password first");
    }
}
