package app.courtal.notification;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.user.Language;
import org.junit.jupiter.api.Test;

class NotificationTextsTest {

    @Test
    void romanianNumbersTakeDeFromTwenty() {
        assertThat(NotificationTexts.ro(2, "mesaje")).isEqualTo("2 mesaje");
        assertThat(NotificationTexts.ro(19, "mesaje")).isEqualTo("19 mesaje");
        assertThat(NotificationTexts.ro(20, "mesaje")).isEqualTo("20 de mesaje");
        assertThat(NotificationTexts.ro(100, "mesaje")).isEqualTo("100 de mesaje");
        assertThat(NotificationTexts.ro(101, "mesaje")).isEqualTo("101 mesaje");
        assertThat(NotificationTexts.ro(120, "mesaje")).isEqualTo("120 de mesaje");
    }

    @Test
    void textsFollowTheCopyRules() {
        for (Language lang : Language.values()) {
            for (String text : new String[] {
                NotificationTexts.joinRequest(lang, 1, "Mara", "Football 6v6"),
                NotificationTexts.joinRequest(lang, 4, "Mara", "Football 6v6"),
                NotificationTexts.requestAccepted(lang, "Vlad", "Football 6v6"),
                NotificationTexts.requestDeclined(lang, "Vlad", "Football 6v6"),
                NotificationTexts.gameChanged(lang, "Vlad", "Football 6v6"),
                NotificationTexts.gameCancelled(lang, "Vlad", "Football 6v6"),
                NotificationTexts.chatMessage(lang, 1, "Football 6v6"),
                NotificationTexts.chatMessage(lang, 3, "Football 6v6"),
                NotificationTexts.matchFound(lang, 1, "Football 6v6"),
                NotificationTexts.matchFound(lang, 21, "Football 6v6")
            }) {
                assertThat(text).doesNotContain("·", "—", "–", "!");
            }
        }
    }
}
