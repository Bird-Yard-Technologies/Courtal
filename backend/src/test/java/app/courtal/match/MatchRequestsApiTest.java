package app.courtal.match;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * Find a match (COURTAL-82): requests, the games that fit them by decision D7, and the notification for a new match.
 * Andrei organises; Mara looks for a game.
 */
class MatchRequestsApiTest extends GameTestSupport {

    /** Clujana's location in the seed. TCI Social Club is about 4.5 km from it; Best Tenis has no location. */
    static final double CLUJANA_LAT = 46.789972;

    static final double CLUJANA_LNG = 23.611365;

    Person andrei;
    Person mara;

    @BeforeEach
    void people() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "en");
    }

    /** Tennis in Cluj-Napoca on these days, at these times of day, within 5 km, without a location. */
    ObjectNode request(List<LocalDate> days, String... windows) {
        ObjectNode r = json.createObjectNode();
        r.put("sportId", "tennis").put("cityId", "cluj").put("distanceKm", 5).putNull("near");
        ArrayNode d = r.putArray("days");
        days.forEach(day -> d.add(day.toString()));
        r.put("perDay", false);
        ArrayNode w = r.putArray("timeWindowIds");
        for (String window : windows) {
            w.add(window);
        }
        r.putArray("hoursByDay");
        return r;
    }

    ObjectNode near(ObjectNode request, int km) {
        request.put("distanceKm", km);
        request.putObject("near").put("lat", CLUJANA_LAT).put("lng", CLUJANA_LNG);
        return request;
    }

    HttpResponse<String> send(Person who, ObjectNode body) throws Exception {
        return call(who.token(), "POST", "/api/v1/me/match-requests", body);
    }

    JsonNode sent(Person who, ObjectNode body) throws Exception {
        HttpResponse<String> r = send(who, body);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return json.readTree(r.body());
    }

    String path(JsonNode request) {
        return "/api/v1/me/match-requests/" + request.get("id").asString();
    }

    JsonNode again(Person who, JsonNode request) throws Exception {
        return ok(call(who.token(), "GET", path(request), null));
    }

    JsonNode matches(Person who, JsonNode request) throws Exception {
        return ok(call(who.token(), "GET", path(request) + "/matches", null));
    }

    List<String> gameIds(JsonNode page) {
        List<String> ids = new ArrayList<>();
        page.get("items").forEach(m -> ids.add(m.get("game").get("id").asString()));
        return ids;
    }

    List<String> matchNotifications(Person who) throws Exception {
        List<String> texts = new ArrayList<>();
        ok(call(who.token(), "GET", "/api/v1/me/notifications", null))
                .get("items")
                .forEach(n -> {
                    if (n.get("type").asString().equals("match_found")) {
                        texts.add(n.get("text").asString());
                    }
                });
        return texts;
    }

    /** A tennis singles game open to everyone, with one free spot. */
    JsonNode tennis(Person organiser, LocalDate day, String time, String level, String venueId) throws Exception {
        ObjectNode g = singles(day, time);
        g.put("levelId", level);
        if (venueId == null) {
            g.putNull("venueId").put("customVenueName", "The courts behind the school");
        } else {
            g.put("venueId", venueId);
        }
        return create(organiser, g);
    }

    void level(Person who, String level) {
        jdbc.update(
                "INSERT INTO player_levels (user_id, sport_id, survey_level, adjustment, level, answers, surveyed_at,"
                        + " updated_at) VALUES (?, 'tennis', ?::numeric, 0, ?::numeric, '{}'::jsonb, now(), now())",
                who.id(),
                level,
                level);
    }

    @Test
    void aRequestFindsTheGamesThatFitAndCountsThem() throws Exception {
        JsonNode game = tennis(andrei, tomorrow, "18:00", "beg", "clujana");

        JsonNode request = sent(mara, request(List.of(today, tomorrow), "afternoon", "anytime"));
        assertThat(request.get("status").asString()).isEqualTo("open");
        assertThat(request.get("sportId").asString()).isEqualTo("tennis");
        assertThat(request.get("level").isNull()).as("Mara has no tennis level").isTrue();
        assertThat(request.has("levelId")).isFalse();
        assertThat(request.get("near").isNull()).isTrue();
        assertThat(request.get("days")).hasSize(2);
        assertThat(request.get("matchCount").asInt()).isEqualTo(1);

        JsonNode page = matches(mara, request);
        assertThat(page.get("requestStatus").asString()).isEqualTo("open");
        assertThat(gameIds(page)).containsExactly(game.get("id").asString());
        JsonNode match = page.get("items").get(0);
        assertThat(match.get("game").get("levelId").asString()).isEqualTo("beg");
        assertThat(match.get("game").get("organiserFirstName").asString()).isEqualTo("Andrei");
        JsonNode facts = match.get("facts");
        assertThat(facts.get("day").asString()).isEqualTo(tomorrow.toString());
        assertThat(facts.get("startHour").asInt()).isEqualTo(18);
        assertThat(facts.get("timeWindowId").asString())
                .as("the named window, not anytime")
                .isEqualTo("afternoon");
        assertThat(facts.get("distanceKm").isNull()).isTrue();

        JsonNode list = ok(call(mara.token(), "GET", "/api/v1/me/match-requests", null));
        assertThat(list.get("items")).hasSize(1);
        assertThat(list.get("items").get(0).get("matchCount").asInt()).isEqualTo(1);
        assertThat(list.get("nextCursor").isNull()).isTrue();
        assertThat(again(mara, request).get("matchCount").asInt()).isEqualTo(1);

        assertThat(matchNotifications(mara))
                .as("what fits when the request is sent is not news")
                .isEmpty();
    }

    /** COURTAL-320: the same search again shows the open request instead of a second card on Home. */
    @Test
    void theSameSearchTwiceIsOneRequest() throws Exception {
        JsonNode first = sent(mara, near(request(List.of(today, tomorrow), "evening", "morning"), 5));
        String id = first.get("id").asString();

        // The days and times in another order, and a location a few metres away.
        ObjectNode again = near(request(List.of(tomorrow, today), "morning", "evening"), 5);
        again.putObject("near").put("lat", CLUJANA_LAT + 0.0004).put("lng", CLUJANA_LNG - 0.0003);
        HttpResponse<String> r = send(mara, again);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        assertThat(json.readTree(r.body()).get("id").asString()).isEqualTo(id);

        // Anything that changes the search is another request; so is the same one from someone else.
        sent(mara, near(request(List.of(today, tomorrow), "evening"), 5));
        sent(mara, near(request(List.of(today, tomorrow), "evening", "morning"), 10));
        sent(mara, request(List.of(today, tomorrow), "evening", "morning"));
        ObjectNode elsewhere = near(request(List.of(today, tomorrow), "evening", "morning"), 5);
        elsewhere.putObject("near").put("lat", CLUJANA_LAT + 0.05).put("lng", CLUJANA_LNG);
        sent(mara, elsewhere);
        sent(andrei, near(request(List.of(today, tomorrow), "evening", "morning"), 5));

        // Once it is cancelled, sending it again is a new one.
        ok(call(mara.token(), "POST", path(first) + "/cancel", null));
        assertThat(sent(mara, near(request(List.of(today, tomorrow), "evening", "morning"), 5))
                        .get("id")
                        .asString())
                .isNotEqualTo(id);
    }

    @Test
    void eachRuleLeavesOutTheGamesThatDoNotFit() throws Exception {
        // Mara has no level, shares her location at Clujana and asks for tomorrow afternoon within 3 km.
        JsonNode atClujana = tennis(andrei, tomorrow, "18:00", "beg", "clujana");
        JsonNode typedPlace = tennis(andrei, tomorrow, "17:00", "beg", null);
        JsonNode noLocation = tennis(andrei, tomorrow, "16:00", "beg", "besttenis");

        create(andrei, football(tomorrow, "18:00", true, "def")); // another sport
        tennis(andrei, tomorrow, "18:00", "int", "clujana"); // a level she is not in
        tennis(andrei, today.plusDays(2), "18:00", "beg", "clujana"); // another day
        tennis(andrei, tomorrow, "20:00", "beg", "clujana"); // another time of day
        JsonNode far = tennis(andrei, tomorrow, "18:00", "beg", "tci"); // 4.5 km away
        ObjectNode closed = singles(tomorrow, "18:00");
        closed.put("openToEveryone", false);
        create(andrei, closed); // not open to everyone
        create(andrei, singles(tomorrow, "18:00", "Vlad")); // full
        ObjectNode elsewhere = singles(tomorrow, "18:00");
        elsewhere.put("cityId", "buc").putNull("venueId").put("customVenueName", "Herăstrău");
        create(andrei, elsewhere); // another city
        tennis(mara, tomorrow, "18:00", "beg", "clujana"); // her own game

        JsonNode request = sent(mara, near(request(List.of(tomorrow), "afternoon"), 3));
        assertThat(request.get("near").get("lat").asDouble()).isEqualTo(CLUJANA_LAT);
        JsonNode page = matches(mara, request);
        assertThat(gameIds(page))
                .as("soonest first")
                .containsExactly(
                        noLocation.get("id").asString(),
                        typedPlace.get("id").asString(),
                        atClujana.get("id").asString());
        assertThat(request.get("matchCount").asInt()).isEqualTo(3);
        assertThat(page.get("items").get(0).get("facts").get("distanceKm").isNull())
                .as("a venue without a map location matches on the city")
                .isTrue();
        assertThat(page.get("items").get(1).get("facts").get("distanceKm").isNull())
                .as("a typed place matches on the city")
                .isTrue();
        assertThat(page.get("items").get(2).get("facts").get("distanceKm").asDouble())
                .isEqualTo(0.0);

        // Within 5 km the game at TCI fits too.
        JsonNode wider = ok(call(mara.token(), "PUT", path(request), near(request(List.of(tomorrow), "afternoon"), 5)));
        assertThat(wider.get("distanceKm").asInt()).isEqualTo(5);
        assertThat(wider.get("matchCount").asInt()).isEqualTo(4);
        JsonNode widerPage = matches(mara, request);
        assertThat(gameIds(widerPage)).contains(far.get("id").asString());
        widerPage.get("items").forEach(m -> {
            if (m.get("game").get("id").asString().equals(far.get("id").asString())) {
                assertThat(m.get("facts").get("distanceKm").asDouble()).isEqualTo(4.5);
            }
        });

        // Without her location the distance is not used at all.
        JsonNode anywhere = ok(call(mara.token(), "PUT", path(request), request(List.of(tomorrow), "afternoon")));
        assertThat(anywhere.get("matchCount").asInt()).isEqualTo(4);
    }

    @Test
    void aLevelMatchesTheGamesWhoseRangeHoldsItAndChangingItMatchesAgain() throws Exception {
        JsonNode beginner = tennis(andrei, tomorrow, "16:00", "beg", "clujana");
        JsonNode intermediate = tennis(andrei, tomorrow, "17:00", "int", "clujana");
        tennis(andrei, tomorrow, "18:00", "adv", "clujana");

        // 3.0 is the top of Beginner (0 to 3) and inside Intermediate (2 to 5).
        level(mara, "3.0");
        JsonNode request = sent(mara, request(List.of(tomorrow), "anytime"));
        assertThat(request.get("level").decimalValue()).isEqualByComparingTo("3.0");
        assertThat(gameIds(matches(mara, request)))
                .containsExactly(
                        beginner.get("id").asString(), intermediate.get("id").asString());

        // The result screen's slider moves her to 3.5: Intermediate only.
        ObjectNode slider = json.createObjectNode();
        slider.put("adjustment", new java.math.BigDecimal("0.5"));
        ok(call(mara.token(), "PATCH", "/api/v1/me/levels/tennis", slider));
        JsonNode after = again(mara, request);
        assertThat(after.get("level").decimalValue()).isEqualByComparingTo("3.5");
        assertThat(after.get("matchCount").asInt()).isEqualTo(1);
        assertThat(gameIds(matches(mara, request)))
                .containsExactly(intermediate.get("id").asString());
        assertThat(matchNotifications(mara)).as("her own change is not news").isEmpty();
    }

    @Test
    void withPerDayOnTheHoursOfEachDayDecide() throws Exception {
        JsonNode game = tennis(andrei, tomorrow, "18:00", "beg", "clujana");
        tennis(andrei, tomorrow, "10:00", "beg", "clujana");

        ObjectNode body = request(List.of(tomorrow, today.plusDays(2)));
        body.put("perDay", true);
        ArrayNode hours = body.putArray("hoursByDay");
        hours.addObject()
                .put("day", tomorrow.toString())
                .putArray("hours")
                .add(18)
                .add(19);
        hours.addObject()
                .put("day", today.plusDays(2).toString())
                .putArray("hours")
                .add(10);
        JsonNode request = sent(mara, body);
        assertThat(request.get("perDay").asBoolean()).isTrue();
        assertThat(request.get("hoursByDay")).hasSize(2);
        assertThat(request.get("timeWindowIds")).isEmpty();

        JsonNode page = matches(mara, request);
        assertThat(gameIds(page)).containsExactly(game.get("id").asString());
        assertThat(page.get("items").get(0).get("facts").get("timeWindowId").isNull())
                .isTrue();
    }

    @Test
    void aNewGameThatFitsAnOpenRequestIsAnnounced() throws Exception {
        JsonNode request = sent(mara, request(List.of(today, tomorrow, today.plusDays(2)), "evening"));
        assertThat(request.get("matchCount").asInt()).isZero();
        assertThat(matches(mara, request).get("items")).isEmpty();

        tennis(andrei, tomorrow, "10:00", "beg", "clujana"); // not in the evening
        assertThat(matchNotifications(mara)).isEmpty();

        JsonNode game = tennis(andrei, tomorrow, "19:00", "beg", "clujana");
        assertThat(again(mara, request).get("matchCount").asInt()).isEqualTo(1);
        assertThat(gameIds(matches(mara, request)))
                .containsExactly(game.get("id").asString());
        assertThat(matchNotifications(mara)).hasSize(1).first().asString().startsWith("A new game fits your request: ");
        assertThat(matchNotifications(andrei))
                .as("the organiser has no request")
                .isEmpty();
    }

    @Test
    void aFullGameIsAnnouncedWhenASpotFreesUp() throws Exception {
        Person vlad = person("vlad", "en");
        JsonNode game = tennis(andrei, tomorrow, "19:00", "beg", "clujana");
        ok(ask(vlad, game, null));
        String membership = ok(detail(andrei, game))
                .get("requests")
                .get(0)
                .get("membershipId")
                .asString();
        ok(act(andrei, game, membership, "accept"));

        // Full when Mara asks, so it is not among her matches.
        JsonNode request = sent(mara, request(List.of(tomorrow), "evening"));
        assertThat(request.get("matchCount").asInt()).isZero();
        assertThat(matchNotifications(mara)).isEmpty();

        ok(leave(vlad, game));
        assertThat(again(mara, request).get("matchCount").asInt()).isEqualTo(1);
        assertThat(matchNotifications(mara)).hasSize(1);
    }

    @Test
    void aGameIAskedToJoinLeavesMyMatches() throws Exception {
        JsonNode game = tennis(andrei, tomorrow, "19:00", "beg", "clujana");
        JsonNode request = sent(mara, request(List.of(tomorrow), "evening"));
        assertThat(request.get("matchCount").asInt()).isEqualTo(1);

        ok(ask(mara, game, null));
        assertThat(again(mara, request).get("matchCount").asInt()).isZero();
        assertThat(matches(mara, request).get("items")).isEmpty();
    }

    @Test
    void aCancelledGameIsNoLongerAMatch() throws Exception {
        JsonNode game = tennis(andrei, tomorrow, "19:00", "beg", "clujana");
        JsonNode request = sent(mara, request(List.of(tomorrow), "evening"));
        assertThat(request.get("matchCount").asInt()).isEqualTo(1);

        ok(call(andrei.token(), "POST", "/api/v1/games/" + game.get("id").asString() + "/cancel", null));
        assertThat(again(mara, request).get("matchCount").asInt()).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM match_request_matches", Integer.class))
                .isZero();
    }

    @Test
    void aCancelledRequestNoLongerMatches() throws Exception {
        tennis(andrei, tomorrow, "19:00", "beg", "clujana");
        JsonNode request = sent(mara, request(List.of(tomorrow), "evening"));
        assertThat(request.get("matchCount").asInt()).isEqualTo(1);

        JsonNode cancelled = ok(call(mara.token(), "POST", path(request) + "/cancel", null));
        assertThat(cancelled.get("status").asString()).isEqualTo("cancelled");
        assertThat(cancelled.get("matchCount").asInt()).isZero();
        assertThat(ok(call(mara.token(), "POST", path(request) + "/cancel", null))
                        .get("status")
                        .asString())
                .as("cancelling twice changes nothing")
                .isEqualTo("cancelled");

        JsonNode page = matches(mara, request);
        assertThat(page.get("requestStatus").asString()).isEqualTo("cancelled");
        assertThat(page.get("items")).isEmpty();
        assertThat(ok(call(mara.token(), "GET", "/api/v1/me/match-requests", null))
                        .get("items"))
                .as("only open requests are listed")
                .isEmpty();
        assertThat(again(mara, request).get("status").asString()).isEqualTo("cancelled");
        assertProblem(
                call(mara.token(), "PUT", path(request), request(List.of(tomorrow), "evening")),
                409,
                "match-request-cancelled");

        // A new game that would have fitted is not a match, and she is not told.
        tennis(andrei, tomorrow, "20:00", "beg", "clujana");
        assertThat(again(mara, request).get("matchCount").asInt()).isZero();
        assertThat(matchNotifications(mara)).isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM match_request_matches", Integer.class))
                .isZero();
    }

    @Test
    void someoneElsesRequestDoesNotExist() throws Exception {
        JsonNode request = sent(mara, request(List.of(tomorrow), "evening"));

        assertProblem(call(andrei.token(), "GET", path(request), null), 404, "match-request-not-found");
        assertProblem(
                call(andrei.token(), "PUT", path(request), request(List.of(tomorrow), "morning")),
                404,
                "match-request-not-found");
        assertProblem(call(andrei.token(), "POST", path(request) + "/cancel", null), 404, "match-request-not-found");
        assertProblem(call(andrei.token(), "GET", path(request) + "/matches", null), 404, "match-request-not-found");
        assertThat(ok(call(andrei.token(), "GET", "/api/v1/me/match-requests", null))
                        .get("items"))
                .isEmpty();
        assertThat(again(mara, request).get("status").asString()).isEqualTo("open");
    }

    @Test
    void severalRequestsCanBeOpenNewestFirst() throws Exception {
        JsonNode first = sent(mara, request(List.of(tomorrow), "evening"));
        JsonNode second = sent(mara, request(List.of(today), "morning"));

        JsonNode page = ok(call(mara.token(), "GET", "/api/v1/me/match-requests?limit=1", null));
        assertThat(page.get("items")).hasSize(1);
        assertThat(page.get("items").get(0).get("id").asString())
                .isEqualTo(second.get("id").asString());
        JsonNode rest = ok(call(
                mara.token(),
                "GET",
                "/api/v1/me/match-requests?limit=1&cursor="
                        + page.get("nextCursor").asString(),
                null));
        assertThat(rest.get("items").get(0).get("id").asString())
                .isEqualTo(first.get("id").asString());
        assertThat(rest.get("nextCursor").isNull()).isTrue();
    }

    @Test
    void theSheetsMistakesAre400s() throws Exception {
        ObjectNode unknownSport = request(List.of(tomorrow), "evening");
        unknownSport.put("sportId", "curling");
        assertProblem(send(mara, unknownSport), 400, "validation");

        ObjectNode unknownCity = request(List.of(tomorrow), "evening");
        unknownCity.put("cityId", "nowhere");
        assertProblem(send(mara, unknownCity), 400, "validation");

        assertProblem(send(mara, request(List.of(today.minusDays(1)), "evening")), 400, "validation");
        assertProblem(send(mara, request(List.of(today.plusDays(7)), "evening")), 400, "validation");
        assertProblem(send(mara, request(List.of(tomorrow, tomorrow), "evening")), 400, "validation");
        assertProblem(send(mara, request(List.of(), "evening")), 400, "validation");
        assertProblem(send(mara, request(List.of(tomorrow))), 400, "validation");
        assertProblem(send(mara, request(List.of(tomorrow), "evening", "evening")), 400, "validation");

        ObjectNode hoursWithoutPerDay = request(List.of(tomorrow), "evening");
        hoursWithoutPerDay
                .putArray("hoursByDay")
                .addObject()
                .put("day", tomorrow.toString())
                .putArray("hours")
                .add(18);
        assertProblem(send(mara, hoursWithoutPerDay), 400, "validation");

        ObjectNode perDayWithWindows = request(List.of(tomorrow), "evening");
        perDayWithWindows.put("perDay", true);
        assertProblem(send(mara, perDayWithWindows), 400, "validation");

        ObjectNode perDayMissingADay = request(List.of(tomorrow, today.plusDays(2)));
        perDayMissingADay.put("perDay", true);
        perDayMissingADay
                .putArray("hoursByDay")
                .addObject()
                .put("day", tomorrow.toString())
                .putArray("hours")
                .add(18);
        assertProblem(send(mara, perDayMissingADay), 400, "validation");

        ObjectNode tooFar = request(List.of(tomorrow), "evening");
        tooFar.put("distanceKm", 7);
        assertThat(send(mara, tooFar).statusCode()).isEqualTo(400);

        assertThat(ok(call(mara.token(), "GET", "/api/v1/me/match-requests", null))
                        .get("items"))
                .as("nothing was stored")
                .isEmpty();
    }

    @Test
    void aGameCannotTakeALevelTheReferenceDataDoesNotHaveYet() throws Exception {
        // Elite is in the contract (D24) but joins the seed's LEVELS only when the website can show it (COURTAL-129).
        ObjectNode elite = singles(tomorrow, "18:00");
        elite.put("levelId", "elite");
        assertProblem(call(andrei.token(), "POST", "/api/v1/games", elite), 400, "validation");
    }

    @Test
    void theLevelTheOldSheetStillSendsIsIgnored() throws Exception {
        tennis(andrei, tomorrow, "19:00", "beg", "clujana");
        ObjectNode old = request(List.of(tomorrow), "evening");
        old.put("levelId", "adv");
        JsonNode request = sent(mara, old);
        assertThat(request.has("levelId")).isFalse();
        assertThat(request.get("matchCount").asInt())
                .as("Mara has no level, so the Beginner game fits whatever the sheet sent")
                .isEqualTo(1);
    }
}
