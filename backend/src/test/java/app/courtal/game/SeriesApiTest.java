package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.http.HttpResponse;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * COURTAL-91, decision D8: a weekly game creates its next game 3 days before, with last time's players to confirm.
 * The job is run with "today" moved forward, week by week.
 */
class SeriesApiTest extends GameTestSupport {

    @Autowired
    GameSeries series;

    Person andrei;
    Person mara;
    Person ioana;

    @BeforeEach
    void people() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "en");
        ioana = person("ioana", "en");
    }

    ObjectNode weekly(LocalDate day, String time) {
        return football(day, time, false).put("repeat", "weekly");
    }

    JsonNode seriesOf(JsonNode game) throws Exception {
        return ok(call(
                andrei.token(),
                "GET",
                "/api/v1/series/" + game.get("series").get("id").asString(),
                null));
    }

    JsonNode game(String id) throws Exception {
        return ok(call(andrei.token(), "GET", "/api/v1/games/" + id, null));
    }

    JsonNode latest(JsonNode first) throws Exception {
        return game(seriesOf(first).get("latestGameId").asString());
    }

    HttpResponse<String> setSeries(JsonNode first, String status, LocalDate endsOn) throws Exception {
        ObjectNode body = json.createObjectNode().put("status", status);
        if (endsOn == null) {
            body.putNull("endsOn");
        } else {
            body.put("endsOn", endsOn.toString());
        }
        return call(
                andrei.token(),
                "PUT",
                "/api/v1/series/" + first.get("series").get("id").asString(),
                body);
    }

    HttpResponse<String> edit(JsonNode game, ObjectNode body, String scope) throws Exception {
        String q = scope == null ? "" : "?scope=" + scope;
        return call(andrei.token(), "PUT", "/api/v1/games/" + game.get("id").asString() + q, body);
    }

    /** "position: First (confirmed)" for every player, in roster order. */
    static List<String> roster(JsonNode game) {
        List<String> out = new ArrayList<>();
        for (JsonNode row : game.get("roster")) {
            for (JsonNode p : row.get("players")) {
                out.add(row.get("positionId").asString() + ": "
                        + p.get("firstName").asString() + (p.get("confirmed").asBoolean() ? "" : " (to confirm)"));
            }
        }
        return out;
    }

    static String localStart(JsonNode game) {
        return Instant.parse(game.get("startsAt").asString())
                .atZone(GameService.CLUJ)
                .toLocalDateTime()
                .toString();
    }

    @Test
    void aRepeatingGameStartsASeries() throws Exception {
        JsonNode first = create(andrei, weekly(tomorrow, "19:00"));

        assertThat(first.get("repeat").asString()).isEqualTo("weekly");
        JsonNode s = first.get("series");
        assertThat(s.get("repeat").asString()).isEqualTo("weekly");
        assertThat(s.get("status").asString()).isEqualTo("active");
        assertThat(s.get("startTime").asString()).isEqualTo("19:00");
        assertThat(s.get("nextDay").asString()).isEqualTo(tomorrow.plusDays(7).toString());
        assertThat(s.get("weekday").asString()).isEqualTo(InviteMessages.weekdayId(tomorrow.getDayOfWeek()));
        assertThat(s.get("latestGameId").asString()).isEqualTo(first.get("id").asString());
        assertThat(s.get("endsOn").isNull()).isTrue();

        // A one-off game has no series.
        JsonNode once = create(andrei, football(tomorrow, "10:00", false));
        assertThat(once.has("series") && !once.get("series").isNull()).isFalse();
    }

    @Test
    void theNextGameComesThreeDaysBeforeWithLastTimesPlayersToConfirm() throws Exception {
        JsonNode first = create(andrei, weekly(tomorrow, "19:00"));
        ok(joinByLink(mara, first, "mid"));
        ObjectNode price = json.createObjectNode().put("priceRon", 240).put("method", "cash");
        ok(call(andrei.token(), "PUT", "/api/v1/games/" + first.get("id").asString() + "/cost-split", price));
        LocalDate second = tomorrow.plusDays(7);

        assertThat(series.createDue(second.minusDays(4))).isZero();
        assertThat(series.createDue(second.minusDays(3))).isEqualTo(1);
        assertThat(series.createDue(second.minusDays(3))).isZero();

        JsonNode next = latest(first);
        assertThat(next.get("id").asString()).isNotEqualTo(first.get("id").asString());
        assertThat(localStart(next)).isEqualTo(second + "T19:00");
        assertThat(next.get("title").asString()).isEqualTo("Football 6v6");
        assertThat(next.get("venue").get("id").asString()).isEqualTo("faget");
        assertThat(next.get("code").asString()).isNotEqualTo(first.get("code").asString());
        assertThat(roster(next)).containsExactly("gk: Andrei", "def: Vlad", "mid: Mara (to confirm)");
        assertThat(seriesOf(first).get("nextDay").asString())
                .isEqualTo(second.plusDays(7).toString());
        assertThat(jdbc.queryForObject(
                        "SELECT price_bani FROM games WHERE id = ?::uuid",
                        Integer.class,
                        next.get("id").asString()))
                .isEqualTo(24000);

        // Mara is told, and confirms.
        String day = second.format(DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.ENGLISH));
        JsonNode inbox = ok(call(mara.token(), "GET", "/api/v1/me/notifications", null));
        assertThat(inbox.get("items").get(0).get("type").asString()).isEqualTo("next_occurrence");
        assertThat(inbox.get("items").get(0).get("text").asString())
                .isEqualTo("Football 6v6 is on again on " + day + " at 19:00. Confirm your spot.");
        String path = "/api/v1/games/" + next.get("id").asString();
        assertThat(ok(call(mara.token(), "GET", path + "/detail", null))
                        .get("myStatus")
                        .asString())
                .isEqualTo("to_confirm");
        JsonNode confirmed = ok(call(mara.token(), "POST", path + "/my-spot/confirm", null));
        assertThat(confirmed.get("myStatus").asString()).isEqualTo("accepted");
        assertThat(roster(game(next.get("id").asString()))).contains("mid: Mara");
        // Someone who is not in the game cannot confirm it.
        assertProblem(call(ioana.token(), "POST", path + "/my-spot/confirm", null), 404, "game-not-found");

        // Mara leaves this week, so the week after does not keep her.
        assertThat(call(mara.token(), "DELETE", path + "/my-spot", null).statusCode())
                .isEqualTo(204);
        assertThat(series.createDue(second.plusDays(7).minusDays(3))).isEqualTo(1);
        assertThat(roster(latest(first))).containsExactly("gk: Andrei", "def: Vlad");
    }

    @Test
    void pausingResumingAndEnding() throws Exception {
        JsonNode first = create(andrei, weekly(tomorrow, "19:00"));
        LocalDate dueDay = tomorrow.plusDays(4);

        assertThat(ok(setSeries(first, "paused", null)).get("status").asString())
                .isEqualTo("paused");
        assertThat(series.createDue(dueDay)).isZero();

        JsonNode resumed = ok(setSeries(first, "active", null));
        assertThat(resumed.get("nextDay").asString())
                .isEqualTo(tomorrow.plusDays(7).toString());
        assertThat(series.createDue(dueDay)).isEqualTo(1);

        JsonNode ended = ok(setSeries(first, "ended", null));
        assertThat(ended.get("status").asString()).isEqualTo("ended");
        assertThat(ended.get("nextDay").isNull()).isTrue();
        assertThat(series.createDue(dueDay.plusDays(7))).isZero();
        assertProblem(setSeries(first, "active", null), 409, "series-ended");
    }

    @Test
    void cancellingAGameLeavesTheSeriesOnUnlessAskedToEndIt() throws Exception {
        JsonNode first = create(andrei, weekly(tomorrow, "19:00"));
        String url = "/api/v1/games/" + first.get("id").asString() + "/cancel";
        assertThat(ok(call(andrei.token(), "POST", url, null))
                        .get("series")
                        .get("status")
                        .asString())
                .isEqualTo("active");
        assertThat(ok(call(andrei.token(), "POST", url + "?endSeries=true", null))
                        .get("series")
                        .get("status")
                        .asString())
                .as("also from a game that is cancelled already")
                .isEqualTo("ended");
    }

    @Test
    void anEndDateStopsTheSeries() throws Exception {
        JsonNode first = create(andrei, weekly(tomorrow, "19:00"));
        assertProblem(setSeries(first, "active", today.minusDays(1)), 400, "validation");

        ok(setSeries(first, "active", tomorrow.plusDays(6)));
        assertThat(series.createDue(tomorrow.plusDays(4))).isZero();
        assertThat(seriesOf(first).get("status").asString()).isEqualTo("ended");
    }

    @Test
    void theTimeStaysAt19AcrossTheClockChange() throws Exception {
        JsonNode first = create(andrei, weekly(tomorrow, "19:00"));
        // Romania moves its clocks forward on Sunday 28 March 2027.
        jdbc.update(
                "UPDATE game_series SET next_day = DATE '2027-03-24' WHERE id = ?::uuid",
                first.get("series").get("id").asString());

        assertThat(series.createDue(LocalDate.of(2027, 3, 21))).isEqualTo(1);
        JsonNode before = latest(first);
        assertThat(series.createDue(LocalDate.of(2027, 3, 28))).isEqualTo(1);
        JsonNode after = latest(first);

        assertThat(localStart(before)).isEqualTo("2027-03-24T19:00");
        assertThat(localStart(after)).isEqualTo("2027-03-31T19:00");
        assertThat(before.get("startsAt").asString()).startsWith("2027-03-24T17:00");
        assertThat(after.get("startsAt").asString()).startsWith("2027-03-31T16:00");
    }

    @Test
    void editingOnlyThisGameLeavesTheNextOnesAlone() throws Exception {
        JsonNode first = create(andrei, weekly(tomorrow, "19:00"));
        ObjectNode moved = weekly(tomorrow, "20:00").put("venueId", "unirea");

        JsonNode edited = ok(edit(first, moved, "this"));
        assertThat(localStart(edited)).endsWith("T20:00");
        assertThat(edited.get("series").get("startTime").asString()).isEqualTo("19:00");

        series.createDue(tomorrow.plusDays(4));
        JsonNode next = latest(first);
        assertThat(localStart(next)).isEqualTo(tomorrow.plusDays(7) + "T19:00");
        assertThat(next.get("venue").get("id").asString()).isEqualTo("faget");

        // How it repeats changes only for this game and the next ones.
        assertProblem(edit(first, weekly(tomorrow, "19:00").put("repeat", "biweekly"), "this"), 400, "validation");
    }

    @Test
    void editingThisAndTheNextGamesChangesTheSeries() throws Exception {
        JsonNode first = create(andrei, weekly(tomorrow, "19:00"));
        ObjectNode later = weekly(tomorrow, "20:30").put("lengthMinutes", 120).put("repeat", "biweekly");

        JsonNode edited = ok(edit(first, later, "following"));
        assertThat(edited.get("series").get("startTime").asString()).isEqualTo("20:30");
        assertThat(edited.get("series").get("repeat").asString()).isEqualTo("biweekly");
        assertThat(edited.get("series").get("nextDay").asString())
                .isEqualTo(tomorrow.plusDays(14).toString());

        series.createDue(tomorrow.plusDays(11));
        JsonNode next = latest(first);
        assertThat(localStart(next)).isEqualTo(tomorrow.plusDays(14) + "T20:30");
        assertThat(next.get("lengthMinutes").asInt()).isEqualTo(120);

        // "once" for this and the next games ends the series.
        JsonNode stopped = ok(edit(next, weekly(tomorrow, "20:30").put("repeat", "once"), "following"));
        assertThat(stopped.get("series").get("status").asString()).isEqualTo("ended");
    }

    @Test
    void aOneOffGameCanBecomeRepeating() throws Exception {
        JsonNode once = create(andrei, football(tomorrow, "19:00", false));
        JsonNode edited = ok(edit(once, weekly(tomorrow, "19:00"), null));
        assertThat(edited.get("series").get("status").asString()).isEqualTo("active");
    }

    @Test
    void onlyGamesWithADayAndTimeRepeat() throws Exception {
        ObjectNode later =
                football(tomorrow, "19:00", false).put("repeat", "weekly").put("court", "find_later");
        later.putNull("day").putNull("startTime");
        later.putArray("candidateDays").add(tomorrow.toString());
        later.putArray("timeWindowIds").add("evening");
        HttpResponse<String> r = call(andrei.token(), "POST", "/api/v1/games", later);
        assertProblem(r, 400, "validation");
        assertThat(r.body()).contains("repeat");
    }

    @Test
    void onlyTheOrganiserSeesTheSeries() throws Exception {
        JsonNode first = create(andrei, weekly(tomorrow, "19:00"));
        String path = "/api/v1/series/" + first.get("series").get("id").asString();
        assertProblem(call(mara.token(), "GET", path, null), 404, "series-not-found");
        assertProblem(
                call(andrei.token(), "GET", "/api/v1/series/" + UUID.randomUUID(), null), 404, "series-not-found");
    }
}
