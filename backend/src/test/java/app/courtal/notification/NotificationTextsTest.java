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
                NotificationTexts.matchFound(lang, 21, "Football 6v6"),
                NotificationTexts.playerLeft(lang, 1, "Vlad", "Football 6v6", "defender"),
                NotificationTexts.playerLeft(lang, 1, "Vlad", "Football 6v6", null),
                NotificationTexts.playerLeft(lang, 3, "Vlad", "Football 6v6", "defender"),
                NotificationTexts.playerJoined(lang, 1, "Vlad", "Football 6v6"),
                NotificationTexts.playerJoined(lang, 2, "Vlad", "Football 6v6"),
                NotificationTexts.removedFromGame(lang, "Vlad", "Football 6v6"),
                NotificationTexts.groupJoinRequest(lang, 1, "Mara", "Volei miercuri"),
                NotificationTexts.groupJoinRequest(lang, 3, "Mara", "Volei miercuri"),
                NotificationTexts.groupInvitation(lang, "Radu", "Volei miercuri"),
                NotificationTexts.groupRequestAccepted(lang, "Radu", "Volei miercuri")
            }) {
                assertThat(text).doesNotContain("·", "—", "–", "!");
            }
        }
    }

    @Test
    void aDropoutNamesThePlayerAndTheSpotThatOpened() {
        assertThat(NotificationTexts.playerLeft(Language.en, 1, "Vlad", "Football 6v6", "defender"))
                .isEqualTo("Vlad left Football 6v6. A defender spot is open.");
        assertThat(NotificationTexts.playerLeft(Language.en, 1, "Ana", "Volleyball 6v6", "outside hitter"))
                .isEqualTo("Ana left Volleyball 6v6. An outside hitter spot is open.");
        assertThat(NotificationTexts.playerLeft(Language.en, 1, "Ana", "Tennis singles", null))
                .isEqualTo("Ana left Tennis singles. A spot is open.");
        assertThat(NotificationTexts.playerLeft(Language.en, 2, "Ana", "Football 6v6", "defender"))
                .isEqualTo("2 players left Football 6v6. 2 spots are open.");
        assertThat(NotificationTexts.playerLeft(Language.ro, 1, "Vlad", "Fotbal 6v6", "fundaș"))
                .isEqualTo("Vlad a ieșit din Fotbal 6v6. S-a eliberat un loc de fundaș.");
        assertThat(NotificationTexts.playerLeft(Language.ro, 1, "Ana", "Tenis simplu", null))
                .isEqualTo("Ana a ieșit din Tenis simplu. S-a eliberat un loc.");
        assertThat(NotificationTexts.playerLeft(Language.ro, 20, "Ana", "Fotbal 6v6", "fundaș"))
                .isEqualTo("20 de jucători au ieșit din Fotbal 6v6. S-au eliberat 20 de locuri.");
    }

    @Test
    void joiningAndRemovalInBothLanguages() {
        assertThat(NotificationTexts.playerJoined(Language.en, 1, "Vlad", "Football 6v6"))
                .isEqualTo("Vlad joined Football 6v6");
        assertThat(NotificationTexts.playerJoined(Language.en, 3, "Vlad", "Football 6v6"))
                .isEqualTo("3 players joined Football 6v6");
        assertThat(NotificationTexts.playerJoined(Language.ro, 1, "Vlad", "Fotbal 6v6"))
                .isEqualTo("Vlad a intrat în Fotbal 6v6");
        assertThat(NotificationTexts.playerJoined(Language.ro, 3, "Vlad", "Fotbal 6v6"))
                .isEqualTo("3 jucători au intrat în Fotbal 6v6");
        assertThat(NotificationTexts.removedFromGame(Language.en, "Mara", "Football 6v6"))
                .isEqualTo("Mara removed you from Football 6v6");
        assertThat(NotificationTexts.removedFromGame(Language.ro, "Mara", "Fotbal 6v6"))
                .isEqualTo("Mara te-a scos din Fotbal 6v6");
    }

    @Test
    void groupTextsInBothLanguages() {
        assertThat(NotificationTexts.groupJoinRequest(Language.en, 1, "Ana", "Volei miercuri"))
                .isEqualTo("Ana asked to join the group Volei miercuri");
        assertThat(NotificationTexts.groupJoinRequest(Language.en, 2, "Ana", "Volei miercuri"))
                .isEqualTo("2 people asked to join the group Volei miercuri");
        assertThat(NotificationTexts.groupJoinRequest(Language.ro, 1, "Ana", "Volei miercuri"))
                .isEqualTo("Ana a cerut să intre în grupul Volei miercuri");
        assertThat(NotificationTexts.groupJoinRequest(Language.ro, 20, "Ana", "Volei miercuri"))
                .isEqualTo("20 de persoane au cerut să intre în grupul Volei miercuri");
        assertThat(NotificationTexts.groupInvitation(Language.en, "Radu", "Volei miercuri"))
                .isEqualTo("Radu invited you to the group Volei miercuri");
        assertThat(NotificationTexts.groupInvitation(Language.ro, "Radu", "Volei miercuri"))
                .isEqualTo("Radu te-a invitat în grupul Volei miercuri");
        assertThat(NotificationTexts.groupRequestAccepted(Language.en, "Radu", "Volei miercuri"))
                .isEqualTo("Radu accepted you in the group Volei miercuri");
        assertThat(NotificationTexts.groupRequestAccepted(Language.ro, "Radu", "Volei miercuri"))
                .isEqualTo("Radu te-a acceptat în grupul Volei miercuri");
    }
}
