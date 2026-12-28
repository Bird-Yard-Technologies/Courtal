package app.courtal.notification;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.user.Language;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Set;
import org.junit.jupiter.api.Test;

class NotificationTextsTest {

    /** Wednesday 17 December 2026 at 19:00 in Cluj, reminded on the Tuesday. */
    static final ZonedDateTime START = ZonedDateTime.of(2026, 12, 17, 19, 0, 0, 0, ZoneId.of("Europe/Bucharest"));

    static final LocalDate TODAY = LocalDate.of(2026, 12, 16);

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
                NotificationTexts.gameChanged(lang, "Vlad", "Football 6v6", Set.of("notes", "linkJoin"), null, null),
                NotificationTexts.gameChanged(
                        lang,
                        "Vlad",
                        "Football 6v6",
                        Set.of(),
                        java.time.ZonedDateTime.parse("2026-12-29T20:30+02:00[Europe/Bucharest]"),
                        "Făget Sport Arena"),
                NotificationTexts.gameCancelled(lang, "Vlad", "Football 6v6", null, null, null),
                NotificationTexts.gameCancelled(lang, "Vlad", "Football 6v6", null, null, 60),
                NotificationTexts.groupDeleted(lang, "Volei"),
                NotificationTexts.chatMessage(lang, 1, "Football 6v6"),
                NotificationTexts.chatMessage(lang, 3, "Football 6v6"),
                NotificationTexts.matchFound(lang, 1, "Football 6v6"),
                NotificationTexts.signUpOpen(lang, "Football 6v6", START, START.minusHours(23)),
                NotificationTexts.signUpResult(lang, "Football 6v6", START, null),
                NotificationTexts.signUpResult(lang, "Football 6v6", START, 2),
                NotificationTexts.organiserToPick(lang, "Football 6v6", START, 1, 1),
                NotificationTexts.spotOffer(lang, "Football 6v6", START, null, false),
                NotificationTexts.spotOffer(
                        lang, "Football 6v6", START, lang == Language.ro ? "fundaș" : "defender", true),
                NotificationTexts.spotTaken(lang, "Football 6v6", START),
                NotificationTexts.spotFilled(lang, "Mara", "Football 6v6", START),
                NotificationTexts.spotNotFilled(lang, "Football 6v6", START),
                NotificationTexts.organiserToPick(lang, "Football 6v6", START, 3, 20),
                NotificationTexts.matchFound(lang, 21, "Football 6v6"),
                NotificationTexts.playerLeft(lang, 1, "Vlad", "Football 6v6", "defender"),
                NotificationTexts.playerLeft(lang, 1, "Vlad", "Football 6v6", null),
                NotificationTexts.playerLeft(lang, 3, "Vlad", "Football 6v6", "defender"),
                NotificationTexts.playerJoined(lang, 1, "Vlad", "Football 6v6"),
                NotificationTexts.playerJoined(lang, 2, "Vlad", "Football 6v6"),
                NotificationTexts.removedFromGame(lang, "Vlad", "Football 6v6", START, "Făget Sport Arena", 40),
                NotificationTexts.removedFromGame(lang, "Vlad", "Football 6v6", null, null, null),
                NotificationTexts.leftOutWithGroup(lang, "Volei miercuri", "Football 6v6", START, null),
                NotificationTexts.groupJoinRequest(lang, 1, "Mara", "Volei miercuri"),
                NotificationTexts.groupJoinRequest(lang, 3, "Mara", "Volei miercuri"),
                NotificationTexts.groupInvitation(lang, "Radu", "Volei miercuri"),
                NotificationTexts.groupRequestAccepted(lang, "Radu", "Volei miercuri"),
                NotificationTexts.gameReminder(lang, "Football 6v6", START, TODAY, "Făget Sport Arena"),
                NotificationTexts.gameStartsSoon(lang, "Football 6v6", START, 120),
                NotificationTexts.confirmReminder(lang, "Football 6v6", START, TODAY),
                NotificationTexts.notConfirmed(lang, 1, "Football 6v6", START, TODAY),
                NotificationTexts.notConfirmed(lang, 2, "Football 6v6", START, TODAY)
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
        assertThat(NotificationTexts.removedFromGame(Language.en, "Mara", "Football 6v6", null, null, null))
                .isEqualTo("Mara removed you from Football 6v6.");
        assertThat(NotificationTexts.removedFromGame(Language.ro, "Mara", "Fotbal 6v6", null, null, 40))
                .isEqualTo("Mara te-a scos din Fotbal 6v6. Ai plătit 40 RON. Vorbește cu Mara despre bani.");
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

    @Test
    void theEveningBeforeSaysWhenAndWhere() {
        assertThat(NotificationTexts.gameReminder(Language.en, "Football 6v6", START, TODAY, "Făget Sport Arena"))
                .isEqualTo("Football 6v6 tomorrow at 19:00, Făget Sport Arena");
        assertThat(NotificationTexts.gameReminder(Language.ro, "Fotbal 6v6", START, TODAY, "Făget Sport Arena"))
                .isEqualTo("Fotbal 6v6 mâine la 19:00, Făget Sport Arena");
        // Sent after midnight, the game is today.
        LocalDate sameDay = START.toLocalDate();
        assertThat(NotificationTexts.gameReminder(Language.en, "Football 6v6", START, sameDay, "Făget Sport Arena"))
                .isEqualTo("Football 6v6 today at 19:00, Făget Sport Arena");
        assertThat(NotificationTexts.gameReminder(Language.ro, "Fotbal 6v6", START, sameDay, "Făget Sport Arena"))
                .isEqualTo("Fotbal 6v6 azi la 19:00, Făget Sport Arena");
    }

    @Test
    void twoHoursBeforeSaysWhenItStarts() {
        assertThat(NotificationTexts.gameStartsSoon(Language.en, "Football 6v6", START, 120))
                .isEqualTo("Football 6v6 starts at 19:00, in 2 hours");
        assertThat(NotificationTexts.gameStartsSoon(Language.ro, "Fotbal 6v6", START, 120))
                .isEqualTo("Fotbal 6v6 începe la 19:00, peste 2 ore");
        // Sent late, it does not promise 2 hours.
        assertThat(NotificationTexts.gameStartsSoon(Language.en, "Football 6v6", START, 75))
                .isEqualTo("Football 6v6 starts at 19:00");
        assertThat(NotificationTexts.gameStartsSoon(Language.ro, "Fotbal 6v6", START, 75))
                .isEqualTo("Fotbal 6v6 începe la 19:00");
    }

    @Test
    void aPlayerToConfirmIsAskedToConfirmOrLeave() {
        assertThat(NotificationTexts.confirmReminder(Language.en, "Football 6v6", START, TODAY))
                .isEqualTo("Confirm your spot for Football 6v6 tomorrow at 19:00, or leave so someone else can play");
        assertThat(NotificationTexts.confirmReminder(Language.ro, "Fotbal 6v6", START, TODAY))
                .isEqualTo("Confirmă-ți locul la Fotbal 6v6 mâine la 19:00 sau ieși, ca să poată juca altcineva");
    }

    @Test
    void theOrganiserHearsHowManyHaveNotConfirmed() {
        assertThat(NotificationTexts.notConfirmed(Language.en, 1, "Football 6v6", START, TODAY))
                .isEqualTo("1 player has not confirmed Football 6v6 tomorrow");
        assertThat(NotificationTexts.notConfirmed(Language.en, 2, "Football 6v6", START, TODAY))
                .isEqualTo("2 players have not confirmed Football 6v6 tomorrow");
        assertThat(NotificationTexts.notConfirmed(Language.ro, 1, "Fotbal 6v6", START, TODAY))
                .isEqualTo("Un jucător nu și-a confirmat locul la Fotbal 6v6 de mâine");
        assertThat(NotificationTexts.notConfirmed(Language.ro, 2, "Fotbal 6v6", START, TODAY))
                .isEqualTo("2 jucători nu și-au confirmat locul la Fotbal 6v6 de mâine");
        assertThat(NotificationTexts.notConfirmed(Language.ro, 20, "Fotbal 6v6", START, TODAY))
                .isEqualTo("20 de jucători nu și-au confirmat locul la Fotbal 6v6 de mâine");
    }

    @Test
    void spotTexts() {
        assertThat(NotificationTexts.spotOffer(Language.en, "Football 6v6", START, "defender", false))
                .isEqualTo(
                        "A defender spot opened in Football 6v6 on Thursday 17 December at 19:00. The first to take it"
                                + " plays.");
        assertThat(NotificationTexts.spotOffer(Language.en, "Football 6v6", START, "attacker", false))
                .startsWith("An attacker spot opened");
        assertThat(NotificationTexts.spotOffer(Language.ro, "Fotbal 6v6", START, "fundaș", false))
                .isEqualTo("S-a eliberat un loc de fundaș la Fotbal 6v6, joi, 17 decembrie, la 19:00. Primul care îl ia"
                        + " joacă.");
        assertThat(NotificationTexts.spotOffer(Language.ro, "Tenis dublu", START, null, false))
                .isEqualTo("S-a eliberat un loc la Tenis dublu, joi, 17 decembrie, la 19:00. Primul care îl ia joacă.");
        assertThat(NotificationTexts.spotTaken(Language.en, "Football 6v6", START))
                .isEqualTo("The free spot in Football 6v6 on Thursday 17 December at 19:00 was taken");
        assertThat(NotificationTexts.spotTaken(Language.ro, "Fotbal 6v6", START))
                .isEqualTo("Locul liber la Fotbal 6v6, joi, 17 decembrie, la 19:00, a fost luat");
        assertThat(NotificationTexts.spotFilled(Language.en, "Mara", "Football 6v6", START))
                .isEqualTo("Mara took the free spot in Football 6v6 on Thursday 17 December");
        assertThat(NotificationTexts.spotFilled(Language.ro, "Mara", "Fotbal 6v6", START))
                .isEqualTo("Mara a luat locul liber la Fotbal 6v6, joi, 17 decembrie");
        assertThat(NotificationTexts.spotNotFilled(Language.en, "Football 6v6", START))
                .isEqualTo("Nobody took the free spot in Football 6v6 on Thursday 17 December. Share the invite to find"
                        + " someone.");
        assertThat(NotificationTexts.spotNotFilled(Language.ro, "Fotbal 6v6", START))
                .isEqualTo("Nimeni nu a luat locul liber la Fotbal 6v6, joi, 17 decembrie. Trimite invitația ca să"
                        + " găsești pe cineva.");
    }

    @Test
    void organiserToPickTexts() {
        assertThat(NotificationTexts.organiserToPick(Language.en, "Football 6v6", START, 3, 5))
                .isEqualTo(
                        "Choose who plays Football 6v6 on Thursday 17 December at 19:00. 3 spots are free and 5 people"
                                + " are waiting.");
        assertThat(NotificationTexts.organiserToPick(Language.ro, "Fotbal 6v6", START, 1, 20))
                .isEqualTo(
                        "Alege cine joacă la Fotbal 6v6, joi, 17 decembrie, la 19:00. Un loc e liber și 20 de persoane"
                                + " așteaptă.");
    }

    @Test
    void signUpTexts() {
        ZonedDateTime closes = START.minusHours(23); // Wednesday 20:00
        assertThat(NotificationTexts.signUpOpen(Language.en, "Football 6v6", START, closes))
                .isEqualTo(
                        "Sign-up is open for Football 6v6 on Thursday 17 December at 19:00. Sign up by Wednesday 20:00.");
        assertThat(NotificationTexts.signUpOpen(Language.ro, "Fotbal 6v6", START, closes))
                .isEqualTo(
                        "S-a deschis înscrierea la Fotbal 6v6, joi, 17 decembrie, la 19:00. Înscrie-te până miercuri,"
                                + " la 20:00.");
        assertThat(NotificationTexts.signUpResult(Language.en, "Football 6v6", START, null))
                .isEqualTo("You're in for Football 6v6 on Thursday 17 December at 19:00");
        assertThat(NotificationTexts.signUpResult(Language.en, "Football 6v6", START, 2))
                .isEqualTo("You're a reserve, number 2, for Football 6v6 on Thursday 17 December at 19:00");
        assertThat(NotificationTexts.signUpResult(Language.ro, "Fotbal 6v6", START, null))
                .isEqualTo("Joci la Fotbal 6v6, joi, 17 decembrie, la 19:00");
        assertThat(NotificationTexts.signUpResult(Language.ro, "Fotbal 6v6", START, 2))
                .isEqualTo("Ești rezervă, numărul 2, la Fotbal 6v6, joi, 17 decembrie, la 19:00");
    }
}
