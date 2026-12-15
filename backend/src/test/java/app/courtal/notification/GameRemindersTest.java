package app.courtal.notification;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameSeries;
import app.courtal.game.GameService;
import app.courtal.game.GameTestSupport;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.zone.ZoneOffsetTransition;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * COURTAL-175, decision D29 Q5: reminders the evening before a game and 2 hours before it, and for repeating games a
 * reminder to confirm (D8). The job is run with "now" moved to each reminder's time; the games and spots are made
 * now, so they were there before.
 */
class GameRemindersTest extends GameTestSupport {

    static final ZoneOffset SUMMER = ZoneOffset.ofHours(3);
    static final ZoneOffset WINTER = ZoneOffset.ofHours(2);

    @Autowired
    GameReminders reminders;

    @Autowired
    GameSeries series;

    /**
     * The day of a one-off game: the day after tomorrow, so its evening before is still ahead whenever the test runs,
     * and the spots taken now come before it.
     */
    LocalDate day = today.plusDays(2);

    Person andrei;
    Person mara;
    Person ioana;

    @BeforeEach
    void people() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "ro");
        ioana = person("ioana", "en");
    }

    /** The reminders someone got, oldest first: "type: text". */
    List<String> remindersOf(Person who) {
        return jdbc.queryForList(
                "SELECT type || ': ' || text FROM notifications"
                        + " WHERE user_id = ? AND type IN ('game_reminder', 'confirm_reminder')"
                        + " ORDER BY created_at, type, text",
                String.class,
                who.id());
    }

    static Instant startOf(JsonNode game) {
        return Instant.parse(game.get("startsAt").asString());
    }

    static Instant eveningBefore(Instant start) {
        return start.atZone(GameService.CLUJ)
                .toLocalDate()
                .minusDays(1)
                .atTime(19, 0)
                .atZone(GameService.CLUJ)
                .toInstant();
    }

    void moveTo(JsonNode game, Instant start) {
        jdbc.update("UPDATE games SET starts_at = ? WHERE id = ?", Timestamp.from(start), id(game));
    }

    static UUID id(JsonNode game) {
        return UUID.fromString(game.get("id").asString());
    }

    @Test
    void playersAndTheOrganiserAreRemindedTheEveningBeforeAndTwoHoursBeforeOnce() throws Exception {
        JsonNode game = create(andrei, football(day, "19:00", true, "fwd"));
        ok(joinByLink(mara, game, "mid"));
        // Ioana only asked: she has no spot, so no reminder.
        ok(ask(ioana, game, "fwd"));
        Instant start = startOf(game);
        Instant evening = eveningBefore(start);
        Instant hoursBefore = start.minus(Duration.ofHours(2));

        assertThat(reminders.sendDue(evening.minusSeconds(60))).isZero();
        assertThat(reminders.sendDue(evening)).isEqualTo(2);
        assertThat(reminders.sendDue(evening.plusSeconds(60))).isZero();
        assertThat(remindersOf(andrei))
                .containsExactly("game_reminder: Football 6v6 tomorrow at 19:00, Făget Sport Arena");
        assertThat(remindersOf(mara)).containsExactly("game_reminder: Fotbal 6v6 mâine la 19:00, Făget Sport Arena");

        assertThat(reminders.sendDue(hoursBefore.minusSeconds(60))).isZero();
        assertThat(reminders.sendDue(hoursBefore)).isEqualTo(2);
        // A second run, as on a second backend, sends nothing.
        assertThat(reminders.sendDue(hoursBefore)).isZero();
        assertThat(reminders.sendDue(hoursBefore.plusSeconds(60))).isZero();
        assertThat(reminders.sendDue(start)).isZero();
        assertThat(remindersOf(andrei))
                .containsExactly(
                        "game_reminder: Football 6v6 tomorrow at 19:00, Făget Sport Arena",
                        "game_reminder: Football 6v6 starts at 19:00, in 2 hours");
        assertThat(remindersOf(mara))
                .containsExactly(
                        "game_reminder: Fotbal 6v6 mâine la 19:00, Făget Sport Arena",
                        "game_reminder: Fotbal 6v6 începe la 19:00, peste 2 ore");
        assertThat(remindersOf(ioana)).isEmpty();

        // Each opens the game, and goes by email as the default settings say.
        assertThat(jdbc.queryForList(
                        "SELECT DISTINCT game_id FROM notifications WHERE type = 'game_reminder'", UUID.class))
                .containsExactly(id(game));
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM notification_deliveries d JOIN notifications n ON n.id = d.notification_id"
                                + " WHERE n.type = 'game_reminder' AND d.channel = 'email'",
                        Integer.class))
                .isEqualTo(4);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM game_reminders", Integer.class))
                .isEqualTo(4);
    }

    @Test
    void remindersFollowTheNotificationSettings() throws Exception {
        ObjectNode off = json.createObjectNode();
        off.putArray("items")
                .addObject()
                .put("type", "game_reminder")
                .put("email", false)
                .put("push", false);
        ok(call(mara.token(), "PATCH", "/api/v1/me/notification-settings", off));
        JsonNode game = create(andrei, football(day, "19:00", false));
        ok(joinByLink(mara, game, "mid"));

        assertThat(reminders.sendDue(eveningBefore(startOf(game)))).isEqualTo(2);

        // Mara still sees it in the app, but gets no email.
        assertThat(remindersOf(mara)).hasSize(1);
        assertThat(jdbc.queryForList(
                        "SELECT n.user_id FROM notification_deliveries d JOIN notifications n"
                                + " ON n.id = d.notification_id WHERE n.type = 'game_reminder'",
                        UUID.class))
                .containsExactly(andrei.id());
    }

    @Test
    void aCancelledGameOrAGameWithoutATimeGetsNoReminder() throws Exception {
        JsonNode cancelled = create(andrei, football(day, "19:00", false));
        ok(joinByLink(mara, cancelled, "mid"));
        ok(call(andrei.token(), "POST", "/api/v1/games/" + id(cancelled) + "/cancel", null));

        ObjectNode later = football(day, "19:00", false)
                .put("court", "find_later")
                .putNull("day")
                .putNull("startTime");
        later.putArray("candidateDays").add(day.toString());
        later.putArray("timeWindowIds").add("evening");
        create(andrei, later);

        Instant start = startOf(cancelled);
        assertThat(reminders.sendDue(eveningBefore(start))).isZero();
        assertThat(reminders.sendDue(start.minus(Duration.ofHours(2)))).isZero();
        assertThat(remindersOf(andrei)).isEmpty();
        assertThat(remindersOf(mara)).isEmpty();
        assertThat(remindersOf(ioana)).isEmpty();
    }

    /** The Sunday of the next clock change of this kind, at least a week from now. */
    static LocalDate nextClockChange(boolean back) {
        ZoneOffsetTransition t =
                GameService.CLUJ.getRules().nextTransition(Instant.now().plus(Duration.ofDays(7)));
        while (t.isOverlap() != back) {
            t = GameService.CLUJ.getRules().nextTransition(t.getInstant());
        }
        return t.getDateTimeBefore().toLocalDate();
    }

    @Test
    void aGameOnTheSundayTheClocksGoBackIsRemindedAtLocalTimes() throws Exception {
        LocalDate sunday = nextClockChange(true);
        JsonNode game = create(andrei, football(day, "19:00", false));
        ok(joinByLink(mara, game, "mid"));
        // Sunday 19:00 is winter time; the evening before, Saturday 19:00, is still summer time.
        moveTo(game, OffsetDateTime.of(sunday.atTime(19, 0), WINTER).toInstant());
        Instant evening =
                OffsetDateTime.of(sunday.minusDays(1).atTime(19, 0), SUMMER).toInstant();
        Instant hoursBefore = OffsetDateTime.of(sunday.atTime(17, 0), WINTER).toInstant();

        assertThat(reminders.sendDue(evening.minusSeconds(60))).isZero();
        assertThat(reminders.sendDue(evening)).isEqualTo(2);
        assertThat(reminders.sendDue(hoursBefore.minusSeconds(60))).isZero();
        assertThat(reminders.sendDue(hoursBefore)).isEqualTo(2);
        assertThat(remindersOf(andrei))
                .containsExactly(
                        "game_reminder: Football 6v6 tomorrow at 19:00, Făget Sport Arena",
                        "game_reminder: Football 6v6 starts at 19:00, in 2 hours");
    }

    @Test
    void aGameOnTheMondayAfterTheClocksGoForwardIsRemindedAtLocalTimes() throws Exception {
        LocalDate sunday = nextClockChange(false);
        JsonNode game = create(andrei, football(day, "19:00", false));
        ok(joinByLink(mara, game, "mid"));
        // Monday 19:00 and the evening before, Sunday 19:00, are both summer time; on Saturday it was winter time.
        moveTo(game, OffsetDateTime.of(sunday.plusDays(1).atTime(19, 0), SUMMER).toInstant());
        Instant evening = OffsetDateTime.of(sunday.atTime(19, 0), SUMMER).toInstant();
        Instant hoursBefore =
                OffsetDateTime.of(sunday.plusDays(1).atTime(17, 0), SUMMER).toInstant();

        assertThat(reminders.sendDue(evening.minusSeconds(60))).isZero();
        assertThat(reminders.sendDue(evening)).isEqualTo(2);
        assertThat(reminders.sendDue(hoursBefore.minusSeconds(60))).isZero();
        assertThat(reminders.sendDue(hoursBefore)).isEqualTo(2);
        assertThat(remindersOf(mara))
                .containsExactly(
                        "game_reminder: Fotbal 6v6 mâine la 19:00, Făget Sport Arena",
                        "game_reminder: Fotbal 6v6 începe la 19:00, peste 2 ore");
    }

    @Test
    void playersStillToConfirmAreAskedOnceAndTheOrganiserHearsHowMany() throws Exception {
        Person dan = person("dan", "en");
        JsonNode first = create(andrei, football(tomorrow, "19:00", false).put("repeat", "weekly"));
        ok(joinByLink(mara, first, "mid"));
        ok(joinByLink(ioana, first, "fwd"));
        ok(joinByLink(dan, first, "def"));
        LocalDate second = tomorrow.plusDays(7);
        assertThat(series.createDue(second.minusDays(3))).isEqualTo(1);
        UUID next = jdbc.queryForObject(
                "SELECT id FROM games WHERE series_id = (SELECT series_id FROM games WHERE id = ?)"
                        + " ORDER BY starts_at DESC LIMIT 1",
                UUID.class,
                id(first));
        // Ioana confirms for this week; Mara and Dan do not.
        ok(call(ioana.token(), "POST", "/api/v1/games/" + next + "/my-spot/confirm", null));
        Instant start = jdbc.queryForObject("SELECT starts_at FROM games WHERE id = ?", Timestamp.class, next)
                .toInstant();
        Instant evening = eveningBefore(start);

        assertThat(reminders.sendDue(evening)).isEqualTo(5);
        assertThat(reminders.sendDue(evening)).isZero();
        assertThat(remindersOf(andrei))
                .containsExactlyInAnyOrder(
                        "confirm_reminder: 2 players have not confirmed Football 6v6 tomorrow",
                        "game_reminder: Football 6v6 tomorrow at 19:00, Făget Sport Arena");
        assertThat(remindersOf(mara))
                .containsExactly("confirm_reminder: Confirmă-ți locul la Fotbal 6v6 mâine la 19:00 sau ieși, ca să"
                        + " poată juca altcineva");
        assertThat(remindersOf(dan))
                .containsExactly("confirm_reminder: Confirm your spot for Football 6v6 tomorrow at 19:00, or leave so"
                        + " someone else can play");
        assertThat(remindersOf(ioana))
                .containsExactly("game_reminder: Football 6v6 tomorrow at 19:00, Făget Sport Arena");
        assertThat(jdbc.queryForObject(
                        "SELECT game_id FROM notifications WHERE type = 'confirm_reminder' AND user_id = ?",
                        UUID.class,
                        mara.id()))
                .isEqualTo(next);

        // Dan confirms after it; his spot counts from then. Mara never does: she is not asked again, nor reminded.
        jdbc.update("UPDATE memberships SET spot_at = '2000-01-01' WHERE game_id = ? AND user_id = ?", next, dan.id());
        ok(call(dan.token(), "POST", "/api/v1/games/" + next + "/my-spot/confirm", null));
        assertThat(jdbc.queryForObject(
                                "SELECT spot_at FROM memberships WHERE game_id = ? AND user_id = ?",
                                Timestamp.class,
                                next,
                                dan.id())
                        .toInstant())
                .isAfter(Instant.parse("2000-01-02T00:00:00Z"));
        Instant hoursBefore = start.minus(Duration.ofHours(2));
        assertThat(reminders.sendDue(hoursBefore)).isEqualTo(3);
        assertThat(remindersOf(dan))
                .hasSize(2)
                .last()
                .isEqualTo("game_reminder: Football 6v6 starts at 19:00, in 2 hours");
        assertThat(remindersOf(mara)).hasSize(1);
    }

    @Test
    void theOrganiserHearsNothingAboutConfirmingWhenEveryoneConfirmed() throws Exception {
        JsonNode first = create(andrei, football(tomorrow, "19:00", false).put("repeat", "weekly"));
        ok(joinByLink(mara, first, "mid"));
        LocalDate second = tomorrow.plusDays(7);
        assertThat(series.createDue(second.minusDays(3))).isEqualTo(1);
        UUID next = jdbc.queryForObject(
                "SELECT id FROM games WHERE series_id = (SELECT series_id FROM games WHERE id = ?)"
                        + " ORDER BY starts_at DESC LIMIT 1",
                UUID.class,
                id(first));
        ok(call(mara.token(), "POST", "/api/v1/games/" + next + "/my-spot/confirm", null));
        Instant start = jdbc.queryForObject("SELECT starts_at FROM games WHERE id = ?", Timestamp.class, next)
                .toInstant();

        assertThat(reminders.sendDue(eveningBefore(start))).isEqualTo(2);
        assertThat(remindersOf(andrei))
                .containsExactly("game_reminder: Football 6v6 tomorrow at 19:00, Făget Sport Arena");
        assertThat(remindersOf(mara)).containsExactly("game_reminder: Fotbal 6v6 mâine la 19:00, Făget Sport Arena");
    }

    @Test
    void aSpotTakenAfterTheReminderTimeGetsNoLateReminder() throws Exception {
        JsonNode game = create(andrei, football(day, "19:00", false));
        ok(joinByLink(mara, game, "mid"));
        ok(joinByLink(ioana, game, "fwd"));
        Instant start = startOf(game);
        Instant evening = eveningBefore(start);
        // Mara got her spot a minute after the evening reminder's time.
        jdbc.update(
                "UPDATE memberships SET spot_at = ? WHERE game_id = ? AND user_id = ?",
                Timestamp.from(evening.plusSeconds(60)),
                id(game),
                mara.id());

        assertThat(reminders.sendDue(evening.plusSeconds(120))).isEqualTo(2);
        assertThat(remindersOf(mara)).isEmpty();
        assertThat(remindersOf(ioana)).hasSize(1);

        // She had it well before 2 hours before, so that one comes.
        assertThat(reminders.sendDue(start.minus(Duration.ofHours(2)))).isEqualTo(3);
        assertThat(remindersOf(mara)).containsExactly("game_reminder: Fotbal 6v6 începe la 19:00, peste 2 ore");
    }

    @Test
    void aGameMovedAfterTheReminderTimeSkipsItAndGetsTheRemindersOfItsNewTime() throws Exception {
        JsonNode game = create(andrei, football(day, "19:00", false));
        Instant evening = eveningBefore(startOf(game));
        assertThat(reminders.sendDue(evening)).isEqualTo(1);

        // The organiser moves it to 20:00; the time counts from when it was set.
        jdbc.update("UPDATE games SET time_set_at = '2000-01-01' WHERE id = ?", id(game));
        JsonNode moved = ok(call(andrei.token(), "PUT", "/api/v1/games/" + id(game), football(day, "20:00", false)));
        Instant start = startOf(moved);
        assertThat(start).isEqualTo(startOf(game).plus(Duration.ofHours(1)));
        assertThat(jdbc.queryForObject("SELECT time_set_at FROM games WHERE id = ?", Timestamp.class, id(game))
                        .toInstant())
                .isAfter(Instant.parse("2000-01-02T00:00:00Z"));

        // Say it was moved a minute after 19:00: that evening's reminder for 20:00 is not sent late.
        jdbc.update("UPDATE games SET time_set_at = ? WHERE id = ?", Timestamp.from(evening.plusSeconds(60)), id(game));
        assertThat(reminders.sendDue(evening.plusSeconds(120))).isZero();

        // Two hours before the new time comes.
        assertThat(reminders.sendDue(start.minus(Duration.ofHours(2)))).isEqualTo(1);
        assertThat(remindersOf(andrei))
                .containsExactly(
                        "game_reminder: Football 6v6 tomorrow at 19:00, Făget Sport Arena",
                        "game_reminder: Football 6v6 starts at 20:00, in 2 hours");
    }
}
