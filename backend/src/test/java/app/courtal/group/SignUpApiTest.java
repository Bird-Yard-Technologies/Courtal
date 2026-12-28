package app.courtal.group;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.SignUps;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * COURTAL-156: sign-up with deadlines for the games of a group (F3). Andrei organises; the others are members. The
 * clock is the real one: a game's sign-up times are moved in the database, as the other game tests move games, and
 * the job ({@link SignUps#advanceDue}) is run by the test.
 */
class SignUpApiTest extends SignUpTestSupport {
    // ---------------------------------------------------------------- the flow

    @Test
    void signUpOpensFillsFirstComeAndDecidesTheListAtClose() throws Exception {
        JsonNode group = group("tennis", null, mara, ioana, radu, elena, dan);
        JsonNode game = create(andrei, doubles(group, today.plusDays(5)));

        // Before opensAt: 2 days before at 18:00.
        JsonNode sheet = ok(detail(mara, game));
        assertThat(sheet.get("signUp").get("state").asString()).isEqualTo("not_open");
        assertThat(sheet.get("myStatus").isNull()).isTrue();
        assertProblem(signUp(mara, game, null), 409, "sign-up-not-open");
        assertThat(myGame(mara, game)).as("listed once sign-up opens").isNull();
        assertThat(names(list(game).get("notAnswered"))).containsExactly("Mara", "Ioana", "Radu", "Elena", "Dan");

        open(game);
        assertThat(signUps.advanceDue()).as("each step once").isZero();
        assertThat(types(mara)).containsExactly("sign_up_open");
        assertThat(types(andrei)).as("the organiser has their spot").isEmpty();
        assertThat(notifications(mara).getFirst()).startsWith("sign_up_open: Sign-up is open for Tennis doubles on ");
        assertThat(notifications(ioana).getFirst()).startsWith("sign_up_open: S-a deschis înscrierea la Tenis dublu, ");
        JsonNode listed = myGame(mara, game);
        assertThat(listed.get("myStatus").isNull()).isTrue();
        assertThat(listed.get("signUpClosesAt").isNull()).isFalse();

        // First come: the three free spots go at once.
        JsonNode in = ok(signUp(mara, game, null));
        assertThat(in.get("myStatus").asString()).isEqualTo("accepted");
        assertThat(in.get("signUp").get("state").asString()).isEqualTo("open");
        assertThat(in.get("signUp").get("myReason").isNull())
                .as("no reason before the list is decided")
                .isTrue();
        assertThat(inChat(mara, game)).isTrue();
        assertThat(ok(notThisWeek(ioana, game)).get("myStatus").asString()).isEqualTo("declined_week");
        assertThat(status(radu, ok(signUp(radu, game, null)))).isEqualTo("accepted");
        ok(signUp(elena, game, null));
        assertThat(ok(signUp(dan, game, null)).get("myStatus").asString())
                .as("no spot left: waiting for the list")
                .isEqualTo("signed_up");
        assertThat(inChat(dan, game)).isFalse();

        // Radu leaves before the list is decided: Dan, the first one waiting, gets his spot.
        ok(leave(radu, game));
        assertThat(status(radu, game)).isEqualTo("declined_week");
        assertThat(status(dan, game)).isEqualTo("accepted");
        assertThat(inChat(dan, game)).isTrue();
        assertThat(notifications(dan).getFirst())
                .as("he did nothing himself, so he is told at once")
                .startsWith("sign_up_result: You're in for Tennis doubles on ");
        assertThat(status(radu, ok(signUp(radu, game, null))))
                .as("signing up again is a new sign-up, at the end")
                .isEqualTo("signed_up");

        JsonNode provisional = list(game);
        assertThat(provisional.get("state").asString()).isEqualTo("open");
        assertThat(provisional.get("rule").asString()).isEqualTo("first_come");
        assertThat(names(provisional.get("playing"))).containsExactly("Andrei", "Mara", "Elena", "Dan");
        assertThat(provisional.get("playing").get(0).get("reason").asString()).isEqualTo("organiser");
        assertThat(names(provisional.get("reserves"))).containsExactly("Radu");
        assertThat(names(provisional.get("notThisWeek"))).containsExactly("Ioana");
        assertThat(provisional.get("notAnswered")).isEmpty();
        assertThat(provisional.get("left")).isEmpty();

        close(game);
        JsonNode decided = ok(detail(radu, game));
        assertThat(decided.get("myStatus").asString()).isEqualTo("reserve");
        assertThat(decided.get("myReservePlace").asInt()).isEqualTo(1);
        assertThat(decided.get("signUp").get("state").asString()).isEqualTo("decided");
        assertThat(decided.get("signUp").get("myReason").asString()).isEqualTo("sign_up_order");
        assertThat(myGame(radu, game).get("myReservePlace").asInt()).isEqualTo(1);
        assertThat(notifications(radu).getFirst())
                .startsWith("sign_up_result: You're a reserve, number 1, for Tennis doubles on ");
        assertThat(notifications(mara).getFirst()).startsWith("sign_up_result: You're in for Tennis doubles on ");
        assertThat(types(ioana)).as("only who signed up hears the result").containsExactly("sign_up_open");

        // After closesAt: the end of the reserves.
        JsonNode late = ok(signUp(ioana, game, null));
        assertThat(late.get("myStatus").asString()).isEqualTo("reserve");
        assertThat(late.get("myReservePlace").asInt()).isEqualTo(2);
        assertThat(late.get("signUp").get("myReason").asString()).isEqualTo("signed_up_after_close");

        // A late leave: Mara's attendance is a late cancel.
        lateNow(game);
        ok(notThisWeek(mara, game));
        assertThat(status(mara, game)).isEqualTo("declined_week");
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM attendance_records WHERE user_id = ? AND attendance = 'late_cancel'",
                        Integer.class,
                        mara.id()))
                .isEqualTo(1);
        JsonNode after = list(game);
        assertThat(names(after.get("playing"))).containsExactly("Andrei", "Elena", "Dan");
        assertThat(names(after.get("reserves"))).containsExactly("Radu", "Ioana");
        assertThat(names(after.get("left"))).containsExactly("Mara");
        assertThat(after.get("left").get(0).get("lateCancel").asBoolean()).isTrue();
        // Her spot is offered to the reserves (COURTAL-158), so it is not counted as free.
        assertThat(after.get("openPositions").get(0).get("open").asInt()).isZero();
        assertThat(after.get("replacements")).hasSize(1);
        assertThat(types(radu)).contains("spot_offer");
        assertThat(myGame(mara, game).get("myStatus").asString()).isEqualTo("declined_week");
    }

    @Test
    void onlyMembersSignUpAndOnlyForAGroupsGame() throws Exception {
        JsonNode group = group("tennis", null, mara);
        ObjectNode body = doubles(group, today.plusDays(5)).put("openToEveryone", true);
        JsonNode game = create(andrei, body);
        open(game);

        assertProblem(signUp(radu, game, null), 403, "not-a-member");
        assertProblem(notThisWeek(radu, game), 403, "not-a-member");
        assertProblem(joinByLink(mara, game, null), 409, "already-member");
        assertProblem(ask(mara, game, null), 409, "already-member");
        assertProblem(notThisWeek(andrei, game), 409, "organiser-cannot-leave");
        assertProblem(signUp(mara, game, "fwd"), 400, "validation");
        assertProblem(
                call(mara.token(), "GET", "/api/v1/games/" + id(game) + "/sign-ups", null), 404, "game-not-found");

        // Someone outside the group asks with the link, and takes a free spot when the organiser accepts them.
        ok(joinByLink(radu, game, null));
        assertThat(names(list(game).get("playing"))).containsExactly("Andrei");
        String request = ok(detail(andrei, game))
                .path("requests")
                .path(0)
                .path("membershipId")
                .asString();
        ok(call(andrei.token(), "POST", "/api/v1/games/" + id(game) + "/members/" + request + "/accept", null));
        JsonNode list = list(game);
        assertThat(list.get("playing").get(1).get("reason").asString()).isEqualTo("joined_from_link");
        assertThat(names(list.get("notAnswered"))).containsExactly("Mara");

        JsonNode other = create(andrei, doubles(group, today.plusDays(5)).putNull("groupId"));
        assertProblem(signUp(mara, other, null), 404, "game-not-found");
        assertProblem(signUp(andrei, other, null), 409, "not-a-group-game");
        assertProblem(
                call(andrei.token(), "GET", "/api/v1/games/" + id(other) + "/sign-ups", null), 409, "not-a-group-game");
    }

    @Test
    void theLinkOfAGroupsGameSendsMembersToTheGameAndLetsOthersAsk() throws Exception {
        JsonNode group = group("tennis", settings("first_come", null, false), mara);
        JsonNode game = create(andrei, doubles(group, today.plusDays(5)));
        open(game);
        String link = "/api/v1/public/invites/" + game.get("code").asString();

        JsonNode member = ok(call(mara.token(), "GET", link, null));
        assertThat(member.get("groupMember").asBoolean()).isTrue();
        assertThat(member.get("gameId").asString()).isEqualTo(id(game));
        assertThat(member.get("myStatus").isNull()).isTrue();

        // Someone from outside asks, although the game's own link lets people straight in.
        JsonNode outsider = ok(call(dan.token(), "GET", link, null));
        assertThat(outsider.get("groupMember").asBoolean()).isFalse();
        assertThat(outsider.get("gameId").isNull()).isTrue();
        assertThat(outsider.get("linkJoin").asString()).isEqualTo("approval");
        assertThat(ok(joinByLink(dan, game, null)).get("status").asString()).isEqualTo("requested");
        JsonNode sheet = ok(detail(dan, game));
        assertThat(sheet.get("myStatus").asString()).isEqualTo("requested");
        assertThat(sheet.get("signUp").isNull()).as("not theirs to sign up").isTrue();
        assertThat(ok(detail(mara, game)).get("signUp").isNull()).isFalse();

        // Once the list is decided, the spots left go to whoever has the link.
        close(game);
        assertThat(ok(call(elena.token(), "GET", link, null)).get("linkJoin").asString())
                .isEqualTo("instant");
        assertThat(ok(joinByLink(elena, game, null)).get("status").asString()).isEqualTo("accepted");
    }

    @Test
    void withPositionsTheListIsDecidedPerPosition() throws Exception {
        JsonNode group = group("football", null, mara, ioana, radu);
        // Football 6v6: Andrei in goal and Vlad by name in defence; one goalkeeper spot is left.
        JsonNode game =
                create(andrei, football(today.plusDays(5), "19:00", false).put("groupId", id(group)));
        open(game);

        assertProblem(signUp(mara, game, null), 400, "validation");
        assertThat(ok(signUp(mara, game, "gk")).get("myStatus").asString()).isEqualTo("accepted");
        assertThat(ok(signUp(ioana, game, "gk")).get("myStatus").asString()).isEqualTo("signed_up");
        assertThat(ok(signUp(radu, game, "fwd")).get("myStatus").asString()).isEqualTo("accepted");

        close(game);
        JsonNode ioanas = ok(detail(ioana, game));
        assertThat(ioanas.get("myStatus").asString()).isEqualTo("reserve");
        assertThat(ioanas.get("myReservePlace").asInt()).isEqualTo(1);
        assertThat(ioanas.get("signUp").get("myPositionId").asString()).isEqualTo("gk");

        // Signing up again for another position with a free spot takes it.
        JsonNode moved = ok(signUp(ioana, game, "mid"));
        assertThat(moved.get("myStatus").asString()).isEqualTo("accepted");
        assertThat(moved.get("signUp").get("myPositionId").asString()).isEqualTo("mid");
    }

    @Test
    void aGameCreatedAfterItsTimesTakesTheStepsAtOnce() throws Exception {
        // Sign-up opens and closes 2 days before, cancelling is late from the day before: all past for tomorrow.
        ObjectNode early = json.createObjectNode()
                .put("rule", "first_come")
                .put("lastAfterLateCancel", false)
                .put("waveMinutes", 60)
                .put("lastWave", "nobody");
        early.putObject("opensAt").put("daysBefore", 2).put("time", "00:00");
        early.putObject("closesAt").put("daysBefore", 2).put("time", "00:30");
        early.putObject("lateAfter").put("daysBefore", 1).put("time", "00:00");
        JsonNode group = group("tennis", early, mara, ioana);
        JsonNode game = create(andrei, doubles(group, tomorrow));

        assertThat(signUps.advanceDue())
                .as("already taken when the game was created")
                .isZero();
        JsonNode sheet = ok(detail(mara, game));
        assertThat(sheet.get("signUp").get("state").asString()).isEqualTo("decided");
        assertThat(types(mara)).containsExactly("sign_up_open");

        JsonNode in = ok(signUp(mara, game, null));
        assertThat(in.get("myStatus").asString()).isEqualTo("accepted");
        assertThat(in.get("signUp").get("myReason").asString()).isEqualTo("signed_up_after_close");
    }

    @Test
    void aWeeklyGroupGameAcrossThreeWeeks() throws Exception {
        JsonNode group = group("tennis", null, mara, ioana, radu);
        LocalDate day = tomorrow;
        JsonNode game = create(andrei, doubles(group, day).put("repeat", "weekly"));

        for (int week = 0; week < 3; week++) {
            if (week > 0) {
                day = day.plusDays(7);
                assertThat(series.createDue(day.minusDays(3))).isEqualTo(1);
                String latest = ok(call(
                                andrei.token(),
                                "GET",
                                "/api/v1/series/" + game.get("series").get("id").asString(),
                                null))
                        .get("latestGameId")
                        .asString();
                game = ok(call(andrei.token(), "GET", "/api/v1/games/" + latest, null));
                JsonNode fresh = list(game);
                assertThat(names(fresh.get("playing")))
                        .as("week %d: nobody carried over, nobody to confirm", week)
                        .containsExactly("Andrei");
                assertThat(names(fresh.get("notAnswered"))).containsExactly("Mara", "Ioana", "Radu");
            }
            open(game);
            ok(signUp(mara, game, null));
            ok(notThisWeek(ioana, game));
            ok(signUp(radu, game, null));
            close(game);
            JsonNode decided = list(game);
            assertThat(decided.get("state").asString()).isEqualTo("decided");
            assertThat(names(decided.get("playing"))).containsExactly("Andrei", "Mara", "Radu");
            assertThat(names(decided.get("notThisWeek"))).containsExactly("Ioana");

            lateNow(game);
            ok(leave(radu, game));
            assertThat(list(game).get("left").get(0).get("lateCancel").asBoolean())
                    .isTrue();
        }
        assertThat(types(mara).stream().filter("sign_up_result"::equals).count())
                .isEqualTo(3);
        assertThat(types(mara)).doesNotContain("next_occurrence", "confirm_reminder");
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM attendance_records WHERE user_id = ? AND attendance = 'late_cancel'",
                        Integer.class,
                        radu.id()))
                .isEqualTo(3);
    }

    @Test
    void newSettingsApplyToGamesWhoseSignUpHasNotOpened() throws Exception {
        JsonNode group = group("tennis", null, mara);
        JsonNode game = create(andrei, doubles(group, today.plusDays(5)));
        String before = list(game).get("closesAt").asString();

        ObjectNode settings = json.createObjectNode()
                .put("rule", "first_come")
                .put("lastAfterLateCancel", false)
                .put("waveMinutes", 60)
                .put("lastWave", "nobody");
        settings.putObject("opensAt").put("daysBefore", 2).put("time", "18:00");
        settings.putObject("closesAt").put("daysBefore", 1).put("time", "12:00");
        settings.putObject("lateAfter").put("daysBefore", 1).put("time", "22:00");
        ok(call(
                andrei.token(),
                "PATCH",
                "/api/v1/groups/" + id(group),
                json.createObjectNode().set("signUp", settings)));
        String after = list(game).get("closesAt").asString();
        assertThat(after).isNotEqualTo(before);
    }

    @Test
    void theRotationAlternatesForFourWeeksAndALateCancellationGoesLastNextWeek() throws Exception {
        JsonNode group = group("tennis", settings("rotation", 2, true), mara, ioana, radu, elena);
        subgroups(group, mara, "a", ioana, "a", radu, "b", elena, "b");
        LocalDate day = tomorrow;
        JsonNode first = create(andrei, doubles(group, day).put("repeat", "weekly"));
        JsonNode game = first;

        // Week 1, A has priority: Mara and Ioana get spots as they sign up; the last spot goes to Radu, first of B.
        assertThat(list(game).get("prioritySubgroup").asString()).isEqualTo("a");
        open(game);
        ok(signUp(radu, game, null));
        ok(signUp(elena, game, null));
        assertThat(ok(signUp(mara, game, null)).get("myStatus").asString()).isEqualTo("accepted");
        JsonNode ioanas = ok(signUp(ioana, game, null));
        assertThat(ioanas.get("myStatus").asString()).isEqualTo("accepted");
        assertThat(ioanas.get("signUp").get("prioritySubgroup").asString()).isEqualTo("a");
        assertThat(status(radu, game)).as("B waits for closesAt").isEqualTo("signed_up");
        close(game);
        JsonNode week1 = list(game);
        assertThat(reasons(week1.get("playing")))
                .containsExactly(
                        "Andrei organiser", "Radu sign_up_order", "Mara priority_group", "Ioana priority_group");
        assertThat(names(week1.get("reserves"))).containsExactly("Elena");
        // Mara cancels late.
        lateNow(game);
        ok(leave(mara, game));

        // Week 2, B has priority; Mara signs up first but goes last for cancelling late.
        day = day.plusDays(7);
        game = nextWeek(first, day);
        assertThat(list(game).get("prioritySubgroup").asString()).isEqualTo("b");
        open(game);
        assertThat(ok(signUp(mara, game, null)).get("myStatus").asString()).isEqualTo("signed_up");
        ok(signUp(ioana, game, null));
        assertThat(ok(signUp(radu, game, null)).get("myStatus").asString()).isEqualTo("accepted");
        ok(signUp(elena, game, null));
        close(game);
        JsonNode week2 = list(game);
        assertThat(reasons(week2.get("playing")))
                .containsExactly(
                        "Andrei organiser", "Ioana sign_up_order", "Radu priority_group", "Elena priority_group");
        assertThat(reasons(week2.get("reserves"))).containsExactly("Mara cancelled_late_last_time");

        // Week 3, A again; nobody cancelled late in week 2.
        day = day.plusDays(7);
        game = nextWeek(first, day);
        assertThat(list(game).get("prioritySubgroup").asString()).isEqualTo("a");
        open(game);
        ok(signUp(elena, game, null));
        ok(signUp(radu, game, null));
        ok(signUp(mara, game, null));
        ok(signUp(ioana, game, null));
        close(game);
        JsonNode week3 = list(game);
        assertThat(names(week3.get("playing"))).containsExactly("Andrei", "Elena", "Mara", "Ioana");
        assertThat(names(week3.get("reserves"))).containsExactly("Radu");

        // Week 4, B.
        day = day.plusDays(7);
        game = nextWeek(first, day);
        assertThat(list(game).get("prioritySubgroup").asString()).isEqualTo("b");
    }

    /** COURTAL-402: from singles to doubles, before the list is decided and after. */
    @Test
    void aBiggerGameTakesInTheReserves() throws Exception {
        JsonNode group = group("tennis", null, mara, ioana, radu);
        ObjectNode singles = doubles(group, today.plusDays(5)).put("formatId", "singles");
        JsonNode game = create(andrei, singles);
        open(game);
        ok(signUp(mara, game, null));
        assertThat(status(ioana, ok(signUp(ioana, game, null)))).isEqualTo("signed_up");
        ok(call(andrei.token(), "PUT", "/api/v1/games/" + id(game), doubles(group, today.plusDays(5))));
        assertThat(status(ioana, game)).isEqualTo("accepted");
        assertThat(types(ioana)).contains("sign_up_result");

        JsonNode decided = create(andrei, singles.put("startTime", "20:30"));
        open(decided);
        ok(signUp(mara, decided, null));
        ok(signUp(ioana, decided, null));
        close(decided);
        assertThat(status(ioana, decided)).isEqualTo("reserve");
        ok(call(
                andrei.token(),
                "PUT",
                "/api/v1/games/" + id(decided),
                doubles(group, today.plusDays(5)).put("startTime", "20:30")));
        assertThat(types(ioana)).as("the new place is offered to her").contains("spot_offer");
        assertThat(ok(detail(ioana, decided)).get("mySpotOffers")).hasSize(1);
    }

    /** COURTAL-402. */
    @Test
    void deletingTheGroupTellsTheReservesOfItsGames() throws Exception {
        JsonNode group = group("tennis", null, mara, ioana);
        JsonNode game = create(andrei, doubles(group, today.plusDays(5)).put("formatId", "singles"));
        open(game);
        ok(signUp(mara, game, null));
        ok(signUp(ioana, game, null));
        assertThat(call(andrei.token(), "DELETE", "/api/v1/groups/" + id(group), null)
                        .statusCode())
                .isEqualTo(204);
        assertThat(status(mara, game)).isEqualTo("accepted");
        assertThat(notifications(ioana))
                .anySatisfy(text -> assertThat(text)
                        .startsWith("removed_from_game: Grupul ")
                        .contains(" a fost șters. Nu mai ești rezervă la Tenis simplu: "));
        assertThat(notifications(mara))
                .as("she keeps her place, and is told about the group")
                .noneSatisfy(text -> assertThat(text).contains("reserve"))
                .anySatisfy(text -> assertThat(text).startsWith("removed_from_game: The organiser deleted the group "));
    }

    @Test
    void theOrganiserMovesPlayersAndTheMoveWins() throws Exception {
        JsonNode group = group("tennis", null, mara, ioana, radu, elena);
        JsonNode game = create(andrei, doubles(group, today.plusDays(5)));
        open(game);
        ok(signUp(mara, game, null));
        ok(signUp(ioana, game, null));
        ok(signUp(radu, game, null));
        ok(signUp(elena, game, null)); // waits: the game is full

        JsonNode list = list(game);
        assertProblem(move(andrei, game, membership(list, "Elena"), "playing"), 409, "game-full");
        assertProblem(move(mara, game, membership(list, "Elena"), "playing"), 404, "game-not-found");
        assertProblem(move(andrei, game, java.util.UUID.randomUUID().toString(), "playing"), 404, "member-not-found");

        // Radu to the reserves before the list is decided: Elena, first waiting, gets his spot; Radu waits first.
        JsonNode moved = ok(move(andrei, game, membership(list, "Radu"), "reserves"));
        assertThat(names(moved.get("playing"))).containsExactly("Andrei", "Mara", "Ioana", "Elena");
        assertThat(reasons(moved.get("reserves"))).containsExactly("Radu moved_by_organiser");
        assertThat(inChat(radu, game)).isFalse();
        assertThat(inChat(elena, game)).isTrue();

        close(game);
        JsonNode decided = list(game);
        assertThat(names(decided.get("reserves")))
                .as("the move wins over the rule")
                .containsExactly("Radu");

        // After the list is decided: Ioana to the reserves goes first among them, and Radu takes her spot.
        JsonNode ioanaOut = ok(move(andrei, game, membership(decided, "Ioana"), "reserves"));
        assertThat(names(ioanaOut.get("reserves"))).containsExactly("Ioana", "Radu");
        JsonNode raduIn = ok(move(andrei, game, membership(decided, "Radu"), "playing"));
        assertThat(reasons(raduIn.get("playing")))
                .containsExactly(
                        "Andrei organiser", "Mara sign_up_order", "Radu moved_by_organiser", "Elena sign_up_order");
        assertThat(status(radu, game)).isEqualTo("accepted");
        assertThat(notifications(radu).getFirst()).startsWith("sign_up_result: You're in for Tennis doubles on ");
        assertThat(ok(detail(radu, game)).get("signUp").get("myReason").asString())
                .isEqualTo("moved_by_organiser");
    }

    @Test
    void withOrganiserPicksNobodyGetsASpotUntilTheOrganiserMovesThem() throws Exception {
        JsonNode group = group("tennis", settings("organiser_picks", null, false), mara, ioana);
        JsonNode game = create(andrei, doubles(group, today.plusDays(5)));
        open(game);
        assertThat(ok(signUp(mara, game, null)).get("myStatus").asString()).isEqualTo("signed_up");
        ok(signUp(ioana, game, null));
        close(game);

        JsonNode list = list(game);
        assertThat(names(list.get("playing"))).containsExactly("Andrei");
        assertThat(names(list.get("reserves"))).containsExactly("Mara", "Ioana");
        assertThat(notifications(andrei).getFirst())
                .startsWith("sign_up_result: Choose who plays Tennis doubles on ")
                .endsWith("3 spots are free and 2 people are waiting.");

        JsonNode picked = ok(move(andrei, game, membership(list, "Ioana"), "playing"));
        assertThat(reasons(picked.get("playing"))).containsExactly("Andrei organiser", "Ioana moved_by_organiser");
        assertThat(status(ioana, game)).isEqualTo("accepted");
        assertThat(inChat(ioana, game)).isTrue();
    }

    /** COURTAL-415: their spot goes to the first one waiting, as when they leave. */
    @Test
    void deletingTheAccountGivesTheSpotAway() throws Exception {
        JsonNode group = group("tennis", settings("first_come", null, false), mara, ioana, radu, elena, dan);
        JsonNode game = create(andrei, doubles(group, today.plusDays(5)));
        open(game);
        for (var player : List.of(mara, radu, elena, dan)) {
            ok(signUp(player, game, null));
        }
        assertThat(status(dan, game)).isEqualTo("signed_up");

        assertThat(call(radu.token(), "DELETE", "/api/v1/me?confirm=true", null).statusCode())
                .isEqualTo(204);

        assertThat(status(dan, game)).isEqualTo("accepted");
        assertThat(names(list(game).get("playing"))).containsExactly("Andrei", "Mara", "Elena", "Dan");
    }
}
