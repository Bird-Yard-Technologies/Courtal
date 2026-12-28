package app.courtal.safety;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.auth.GoogleTokenDecoder;
import app.courtal.game.GameTestSupport;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.net.URI;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPublicKey;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * COURTAL-170: reports, blocks and suspensions (decision D29, Q2). Andrei organises, Mara plays, Ioana is a third
 * player who blocked nobody, and Tudor is the team (the {@code TEAM_EMAILS} setting). Reports reach the team through
 * Mailpit.
 */
@TestPropertySource(properties = "courtal.auth.google-client-ids=" + SafetyApiTest.GOOGLE_CLIENT_ID)
class SafetyApiTest extends GameTestSupport {

    static final String PASSWORD = "a-long-enough-secret";
    static final String TEAM_INBOX = "safety@courtal.test";
    static final String GOOGLE_CLIENT_ID = "courtal-web.apps.googleusercontent.com";
    static final KeyPair GOOGLE_KEYS = rsa();

    static final GenericContainer<?> MAILPIT = new GenericContainer<>("axllent/mailpit:v1.34")
            .withExposedPorts(1025, 8025)
            .waitingFor(Wait.forHttp("/livez").forPort(8025));

    static {
        MAILPIT.start();
    }

    @DynamicPropertySource
    static void services(DynamicPropertyRegistry registry) {
        registry.add("spring.mail.host", MAILPIT::getHost);
        registry.add("spring.mail.port", () -> MAILPIT.getMappedPort(1025));
        registry.add("courtal.team.emails", () -> "tudor@example.com, " + TEAM_INBOX);
    }

    /** Google ID tokens signed by a test key, standing in for Google's keys, as in GoogleSignInTest. */
    @TestBean
    GoogleTokenDecoder googleTokenDecoder;

    static GoogleTokenDecoder googleTokenDecoder() {
        NimbusJwtDecoder nimbus = NimbusJwtDecoder.withPublicKey((RSAPublicKey) GOOGLE_KEYS.getPublic())
                .build();
        return nimbus::decode;
    }

    Person andrei;
    Person mara;
    Person ioana;
    Person tudor;

    @BeforeEach
    void people() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "ro");
        ioana = person("ioana", "en");
        tudor = person("tudor", "en");
        clearInbox();
    }

    @AfterEach
    void emptyInbox() throws Exception {
        clearInbox();
    }

    // ================================================================ reports

    @Test
    void aReportOnAPlayerIsStoredAndEmailedToTheTeam() throws Exception {
        HttpResponse<String> sent = report(
                mara,
                json.createObjectNode()
                        .put("userId", andrei.id().toString())
                        .put("reason", "harassment")
                        .put("text", "  Kept insulting the other team after the game.  "));
        assertThat(sent.statusCode()).as(sent.body()).isEqualTo(201);
        JsonNode receipt = json.readTree(sent.body());
        assertThat(fieldNames(receipt)).containsExactlyInAnyOrder("id", "createdAt");

        assertThat(jdbc.queryForList(
                        "SELECT reporter_id::text, reported_id::text, reason, text, message_id FROM reports WHERE id = ?::uuid",
                        receipt.get("id").asString()))
                .singleElement()
                .satisfies(row -> {
                    assertThat(row.get("reporter_id")).isEqualTo(mara.id().toString());
                    assertThat(row.get("reported_id")).isEqualTo(andrei.id().toString());
                    assertThat(row.get("reason")).isEqualTo("harassment");
                    assertThat(row.get("text")).isEqualTo("Kept insulting the other team after the game.");
                    assertThat(row.get("message_id")).isNull();
                });

        JsonNode email = emailsTo(TEAM_INBOX, 1).getFirst();
        assertThat(email.get("Subject").asString()).isEqualTo("Report, player: harassment");
        assertThat(email.get("Text").asString())
                .contains("A report about a player.")
                .contains("Kept insulting the other team after the game.")
                .contains("Reported: Andrei (" + andrei.id() + ")")
                .contains("From: Mara (" + mara.id() + ")")
                .contains(receipt.get("id").asString());
        assertThat(emailsTo("tudor@example.com", 1))
                .as("every team address gets it")
                .anySatisfy(e -> assertThat(e.get("Subject").asString()).isEqualTo("Report, player: harassment"));
    }

    @Test
    void aReportOnAChatMessageCarriesTheMessageText() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", false));
        ok(joinByLink(mara, game, "mid"));
        JsonNode message = say(andrei, game, "You play like a toddler, stay home next time.");

        HttpResponse<String> sent = report(
                mara,
                json.createObjectNode()
                        .put("messageId", message.get("id").asString())
                        .put("reason", "offensive"));
        assertThat(sent.statusCode()).as(sent.body()).isEqualTo(201);
        String id = json.readTree(sent.body()).get("id").asString();

        assertThat(jdbc.queryForList(
                        "SELECT reported_id::text, message_id::text, message_text, text FROM reports WHERE id = ?::uuid",
                        id))
                .singleElement()
                .satisfies(row -> {
                    assertThat(row.get("reported_id"))
                            .as("the sender is the player reported")
                            .isEqualTo(andrei.id().toString());
                    assertThat(row.get("message_id"))
                            .isEqualTo(message.get("id").asString());
                    assertThat(row.get("message_text")).isEqualTo("You play like a toddler, stay home next time.");
                    assertThat(row.get("text")).isNull();
                });

        JsonNode email = emailsTo(TEAM_INBOX, 1).getFirst();
        assertThat(email.get("Subject").asString()).isEqualTo("Report, chat message: offensive");
        assertThat(email.get("Text").asString())
                .contains("A report about a chat message.")
                .contains("Message: You play like a toddler, stay home next time.")
                .contains("Reported: Andrei (" + andrei.id() + ")");
    }

    @Test
    void aReportOnAGamesNotesNamesTheOrganiserAndCarriesTheNotes() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", false).put("notes", "Losers are idiots."));
        JsonNode plain = create(andrei, football(tomorrow, "21:00", true, "mid"));
        ok(joinByLink(mara, game, "mid"));
        ObjectNode body =
                json.createObjectNode().put("gameId", game.get("id").asString()).put("reason", "offensive");

        HttpResponse<String> sent = report(mara, body);
        assertThat(sent.statusCode()).as(sent.body()).isEqualTo(201);

        // The notes are kept as they were, also after the organiser changes them.
        ok(call(
                andrei.token(),
                "PUT",
                "/api/v1/games/" + game.get("id").asString(),
                football(tomorrow, "19:00", false)));
        assertThat(jdbc.queryForList("SELECT reported_id::text, notes_game_id::text, notes_text FROM reports"))
                .singleElement()
                .satisfies(row -> {
                    assertThat(row.get("reported_id")).isEqualTo(andrei.id().toString());
                    assertThat(row.get("notes_game_id"))
                            .isEqualTo(game.get("id").asString());
                    assertThat(row.get("notes_text")).isEqualTo("Losers are idiots.");
                });
        JsonNode email = emailsTo(TEAM_INBOX, 1).getFirst();
        assertThat(email.get("Subject").asString()).isEqualTo("Report, notes: offensive");
        assertThat(email.get("Text").asString())
                .contains("A report about the notes of a game.")
                .contains("Notes: Losers are idiots.")
                .contains("Reported: Andrei (" + andrei.id() + ")");

        // Gone now; never there; a private game she cannot see; her own; and two subjects at once.
        assertProblem(report(mara, body), 404, "game-not-found");
        ObjectNode none = json.createObjectNode()
                .put("gameId", plain.get("id").asString())
                .put("reason", "spam");
        assertProblem(report(mara, none), 404, "game-not-found");
        JsonNode secret = create(andrei, football(tomorrow, "22:00", false).put("notes", "To 11."));
        ObjectNode hidden = json.createObjectNode()
                .put("gameId", secret.get("id").asString())
                .put("reason", "spam");
        assertProblem(report(ioana, hidden), 404, "game-not-found");
        assertProblem(report(andrei, hidden), 400, "validation");
        assertProblem(report(mara, hidden.deepCopy().put("userId", andrei.id().toString())), 400, "validation");
    }

    @Test
    void nobodyReportsThemselvesAndOnlyMembersReportAMessage() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", false));
        ok(joinByLink(mara, game, "mid"));
        JsonNode message = say(andrei, game, "See you at seven.");

        assertProblem(
                report(
                        mara,
                        json.createObjectNode()
                                .put("userId", mara.id().toString())
                                .put("reason", "spam")),
                400,
                "validation");
        assertProblem(
                report(
                        andrei,
                        json.createObjectNode()
                                .put("messageId", message.get("id").asString())
                                .put("reason", "spam")),
                400,
                "validation");
        assertProblem(
                report(
                        ioana,
                        json.createObjectNode()
                                .put("messageId", message.get("id").asString())
                                .put("reason", "spam")),
                404,
                "message-not-found");
        assertProblem(
                report(
                        mara,
                        json.createObjectNode()
                                .put("messageId", UUID.randomUUID().toString())
                                .put("reason", "spam")),
                404,
                "message-not-found");
        assertProblem(
                report(
                        mara,
                        json.createObjectNode()
                                .put("userId", UUID.randomUUID().toString())
                                .put("reason", "spam")),
                404,
                "player-not-found");

        // Exactly one of the two.
        assertProblem(report(mara, json.createObjectNode().put("reason", "spam")), 400, "validation");
        assertProblem(
                report(
                        mara,
                        json.createObjectNode()
                                .put("userId", andrei.id().toString())
                                .put("messageId", message.get("id").asString())
                                .put("reason", "spam")),
                400,
                "validation");
        assertProblem(
                report(
                        mara,
                        json.createObjectNode()
                                .put("userId", andrei.id().toString())
                                .put("reason", "rude")),
                400,
                "validation");
        assertProblem(
                report(
                        mara,
                        json.createObjectNode()
                                .put("userId", andrei.id().toString())
                                .put("reason", "other")
                                .put("text", "x".repeat(501))),
                400,
                "validation");

        assertThat(jdbc.queryForObject("SELECT count(*) FROM reports", Integer.class))
                .isZero();
    }

    @Test
    void sendingReportsIsRateLimited() throws Exception {
        ObjectNode body =
                json.createObjectNode().put("userId", andrei.id().toString()).put("reason", "spam");
        for (int i = 0; i < Reports.REPORTS_PER_HOUR; i++) {
            assertThat(report(mara, body).statusCode()).isEqualTo(201);
        }
        assertProblem(report(mara, body), 429, "too-many-requests");
        assertThat(report(ioana, body).statusCode())
                .as("the limit is per person")
                .isEqualTo(201);
    }

    @Test
    void noResponseShowsWhoReportedWhom() throws Exception {
        JsonNode game = create(andrei, football(tomorrow, "19:00", true, "fwd"));
        ok(joinByLink(mara, game, "mid"));
        JsonNode message = say(andrei, game, "Bring water.");
        ok(call(andrei.token(), "POST", "/api/v1/me/notifications/read", json.createObjectNode()));

        List<String> reportIds = new ArrayList<>();
        for (ObjectNode body : List.of(
                json.createObjectNode()
                        .put("userId", andrei.id().toString())
                        .put("reason", "harassment")
                        .put("text", "Secret words from Mara"),
                json.createObjectNode()
                        .put("messageId", message.get("id").asString())
                        .put("reason", "other"))) {
            HttpResponse<String> sent = report(mara, body);
            assertThat(sent.statusCode()).as(sent.body()).isEqualTo(201);
            JsonNode receipt = json.readTree(sent.body());
            assertThat(fieldNames(receipt)).as("the receipt names nobody").containsExactlyInAnyOrder("id", "createdAt");
            reportIds.add(receipt.get("id").asString());
        }

        // Everything Andrei, the reported player, can read about himself, the game and Mara.
        String chatId = ok(call(
                        andrei.token(), "GET", "/api/v1/games/" + game.get("id").asString() + "/chat", null))
                .get("id")
                .asString();
        List<HttpResponse<String>> seen = List.of(
                call(andrei.token(), "GET", "/api/v1/me", null),
                call(andrei.token(), "GET", "/api/v1/me/notifications", null),
                call(andrei.token(), "GET", "/api/v1/me/blocks", null),
                call(andrei.token(), "GET", "/api/v1/me/games?role=organised", null),
                call(andrei.token(), "GET", "/api/v1/feed", null),
                call(andrei.token(), "GET", "/api/v1/chats", null),
                call(andrei.token(), "GET", "/api/v1/chats/" + chatId + "/messages", null),
                detail(andrei, game),
                call(andrei.token(), "GET", "/api/v1/players/" + mara.id() + "?sportId=football", null),
                call(andrei.token(), "GET", "/api/v1/players/" + andrei.id() + "?sportId=football", null),
                // And what Mara, the reporter, sees of Andrei.
                call(mara.token(), "GET", "/api/v1/players/" + andrei.id() + "?sportId=football", null),
                call(mara.token(), "GET", "/api/v1/me/notifications", null));
        for (HttpResponse<String> r : seen) {
            assertThat(r.statusCode()).as(r.uri() + " " + r.body()).isEqualTo(200);
            assertThat(r.body())
                    .as(r.uri().toString())
                    .doesNotContain("harassment")
                    .doesNotContain("Secret words from Mara")
                    .doesNotContain(reportIds.get(0))
                    .doesNotContain(reportIds.get(1));
        }
        assertThat(ok(call(andrei.token(), "GET", "/api/v1/me/notifications", null))
                        .get("unreadCount")
                        .asInt())
                .as("the reported player is not told")
                .isZero();
    }

    // ================================================================ blocks

    @Test
    void blockingAndTheBlockedList() throws Exception {
        assertThat(profile(andrei, mara).get("blockedByMe").asBoolean()).isFalse();

        JsonNode blocked = ok(block(andrei, mara));
        assertThat(fieldNames(blocked)).containsExactlyInAnyOrder("userId", "firstName", "initial", "blockedAt");
        assertThat(blocked.get("userId").asString()).isEqualTo(mara.id().toString());
        assertThat(blocked.get("firstName").asString()).isEqualTo("Mara");
        assertThat(blocked.get("initial").asString()).isEqualTo("M");
        assertThat(ok(block(andrei, mara)).get("blockedAt").asString())
                .as("blocking twice is fine and keeps the first time")
                .isEqualTo(blocked.get("blockedAt").asString());

        assertThat(profile(andrei, mara).get("blockedByMe").asBoolean()).isTrue();
        assertThat(profile(mara, andrei).get("blockedByMe").asBoolean())
                .as("whether they blocked me is never shown")
                .isFalse();

        assertProblem(block(andrei, andrei), 400, "validation");
        assertProblem(
                call(andrei.token(), "PUT", "/api/v1/me/blocks/" + UUID.randomUUID(), null), 404, "player-not-found");

        // The list: newest first, by first name and initial, paged.
        jdbc.update("UPDATE users SET last_name = 'Pop' WHERE id = ?", ioana.id());
        ok(block(andrei, ioana));
        ok(block(andrei, tudor));
        JsonNode first = ok(call(andrei.token(), "GET", "/api/v1/me/blocks?limit=2", null));
        assertThat(names(first)).containsExactly("Tudor", "Ioana");
        assertThat(first.get("items").get(1).toString()).doesNotContain("Pop").doesNotContain("@");
        JsonNode second = ok(call(
                andrei.token(),
                "GET",
                "/api/v1/me/blocks?limit=2&cursor=" + first.get("nextCursor").asString(),
                null));
        assertThat(names(second)).containsExactly("Mara");
        assertThat(second.get("nextCursor").isNull()).isTrue();
        assertThat(names(ok(call(mara.token(), "GET", "/api/v1/me/blocks", null))))
                .as("only the blocker sees the block")
                .isEmpty();

        assertThat(unblock(andrei, mara).statusCode()).isEqualTo(204);
        assertThat(unblock(andrei, mara).statusCode())
                .as("unblocking twice is fine")
                .isEqualTo(204);
        assertThat(profile(andrei, mara).get("blockedByMe").asBoolean()).isFalse();
        assertThat(names(ok(call(andrei.token(), "GET", "/api/v1/me/blocks", null))))
                .containsExactly("Tudor", "Ioana");
    }

    @Test
    void aBlockedPlayerCannotReachTheBlockersGamesUntilUnblocked() throws Exception {
        JsonNode game = create(andrei, singles(tomorrow, "18:00"));
        ok(block(andrei, mara));

        assertProblem(ask(mara, game, null), 404, "game-not-found");
        assertProblem(detail(mara, game), 404, "game-not-found");
        assertProblem(joinByLink(mara, game, null), 404, "invite-not-found");
        assertProblem(invitePage(mara, game), 404, "invite-not-found");
        assertThat(get("/api/v1/public/invites/" + game.get("code").asString()).statusCode())
                .as("signed out, the invite page works as for anyone")
                .isEqualTo(200);
        assertThat(invitePage(ioana, game).statusCode()).isEqualTo(200);
        assertThat(detail(ioana, game).statusCode()).isEqualTo(200);

        // The blocker can still look at the blocked player's open games: blocking only keeps them out of mine.
        JsonNode hers = create(mara, singles(tomorrow, "20:00"));
        assertThat(detail(andrei, hers).statusCode()).isEqualTo(200);

        assertThat(unblock(andrei, mara).statusCode()).isEqualTo(204);
        assertThat(invitePage(mara, game).statusCode()).isEqualTo(200);
        assertThat(detail(mara, game).statusCode()).isEqualTo(200);
        assertThat(ok(ask(mara, game, null)).get("status").asString()).isEqualTo("requested");
    }

    /** Else the organiser I blocked could still accept me (COURTAL-384). */
    @Test
    void blockingTakesBackMyOwnRequestsToThem() throws Exception {
        JsonNode asked = create(andrei, singles(tomorrow, "18:00"));
        ok(ask(mara, asked, null));
        JsonNode joined = create(andrei, football(tomorrow, "19:00", false));
        ok(joinByLink(mara, joined, "mid"));
        JsonNode others = create(ioana, singles(tomorrow, "20:00"));
        ok(ask(mara, others, null));
        String request = ok(detail(andrei, asked))
                .get("requests")
                .get(0)
                .get("membershipId")
                .asString();

        ok(block(mara, andrei));

        assertThat(ok(detail(andrei, asked)).get("requests")).isEmpty();
        assertThat(act(andrei, asked, request, "accept").statusCode()).isGreaterThanOrEqualTo(400);
        assertThat(ok(detail(mara, joined)).get("myStatus").asString())
                .as("a spot I have is mine to leave")
                .isEqualTo("accepted");
        assertThat(ok(detail(mara, others)).get("myStatus").asString()).isEqualTo("requested");
    }

    @Test
    void aBlockDoesNotChangeWhatAlreadyHappened() throws Exception {
        JsonNode asked = create(andrei, singles(tomorrow, "18:00"));
        ok(ask(mara, asked, null));
        JsonNode joined = create(andrei, football(tomorrow, "19:00", false));
        ok(joinByLink(mara, joined, "mid"));
        JsonNode message = say(mara, joined, "Mersi pentru invitație.");

        ok(block(andrei, mara));

        JsonNode sheet = ok(detail(andrei, asked));
        assertThat(sheet.get("requests"))
                .as("her request is still waiting")
                .singleElement()
                .satisfies(r -> assertThat(r.get("player").get("userId").asString())
                        .isEqualTo(mara.id().toString()));
        assertThat(ok(detail(mara, asked)).get("myStatus").asString()).isEqualTo("requested");
        assertThat(ok(detail(mara, joined)).get("myStatus").asString()).isEqualTo("accepted");
        assertThat(invitePage(mara, joined).statusCode())
                .as("she is in the game, so its link still works for her")
                .isEqualTo(200);
        assertProblem(joinByLink(mara, joined, "mid"), 409, "already-joined");
        String chatId = ok(call(
                        andrei.token(),
                        "GET",
                        "/api/v1/games/" + joined.get("id").asString() + "/chat",
                        null))
                .get("id")
                .asString();
        assertThat(ok(call(andrei.token(), "GET", "/api/v1/chats/" + chatId + "/messages", null))
                        .toString())
                .as("our chat stays")
                .contains(message.get("id").asString());

        // The organiser can still answer the request as usual.
        ok(act(andrei, asked, sheet.get("requests").get(0).get("membershipId").asString(), "decline"));
    }

    @Test
    void neitherSeesTheOthersOpenGames() throws Exception {
        JsonNode his = create(andrei, singles(tomorrow, "18:00"));
        JsonNode hers = create(mara, singles(tomorrow, "19:00"));
        insertTennisProfile(andrei);
        insertTennisProfile(mara);
        assertThat(openGames(mara)).containsExactly(his.get("id").asString());
        assertThat(openGames(andrei)).containsExactly(hers.get("id").asString());
        assertThat(feedGames(mara)).containsExactly(his.get("id").asString());
        assertThat(feedGames(andrei)).containsExactly(hers.get("id").asString());

        ok(block(andrei, mara));
        assertThat(openGames(mara)).as("the blocked player").isEmpty();
        assertThat(openGames(andrei)).as("the blocker").isEmpty();
        assertThat(feedGames(mara)).as("the blocked player's feed").isEmpty();
        assertThat(feedGames(andrei)).as("the blocker's feed").isEmpty();
        assertThat(openGames(ioana)).hasSize(2);

        assertThat(unblock(andrei, mara).statusCode()).isEqualTo(204);
        assertThat(openGames(mara)).containsExactly(his.get("id").asString());
        assertThat(openGames(andrei)).containsExactly(hers.get("id").asString());
        assertThat(feedGames(mara)).containsExactly(his.get("id").asString());
        assertThat(feedGames(andrei)).containsExactly(hers.get("id").asString());
    }

    @Test
    void neitherIsMatchedToTheOthersGames() throws Exception {
        JsonNode his = create(andrei, singles(tomorrow, "19:00"));
        JsonNode hers = create(mara, singles(tomorrow, "20:00"));
        JsonNode maraLooks = sentRequest(mara);
        JsonNode andreiLooks = sentRequest(andrei);
        assertThat(matchIds(mara, maraLooks)).containsExactly(his.get("id").asString());
        assertThat(matchIds(andrei, andreiLooks)).containsExactly(hers.get("id").asString());

        ok(block(andrei, mara));
        assertThat(matchIds(mara, maraLooks)).as("the blocked player").isEmpty();
        assertThat(matchIds(andrei, andreiLooks)).as("the blocker").isEmpty();
        assertThat(matchCount(mara, maraLooks)).isZero();
        assertThat(matchCount(andrei, andreiLooks)).isZero();

        // A new game by the blocker is never announced to the blocked player, nor the other way round.
        create(andrei, singles(tomorrow, "21:00"));
        create(mara, singles(tomorrow, "21:00"));
        assertThat(matchNotifications(mara)).isEmpty();
        assertThat(matchNotifications(andrei)).isEmpty();

        assertThat(unblock(andrei, mara).statusCode()).isEqualTo(204);
        assertThat(matchIds(mara, maraLooks)).hasSize(2).contains(his.get("id").asString());
        assertThat(matchIds(andrei, andreiLooks))
                .hasSize(2)
                .contains(hers.get("id").asString());
    }

    @Test
    void deletingAnAccountDeletesItsBlocksAndTheReportsItMade() throws Exception {
        ok(block(mara, andrei));
        ok(block(andrei, mara));
        ok(block(ioana, andrei));
        ObjectNode aboutAndrei =
                json.createObjectNode().put("userId", andrei.id().toString()).put("reason", "spam");
        assertThat(report(mara, aboutAndrei).statusCode()).isEqualTo(201);
        assertThat(report(ioana, aboutAndrei).statusCode()).isEqualTo(201);
        assertThat(report(
                                andrei,
                                json.createObjectNode()
                                        .put("userId", mara.id().toString())
                                        .put("reason", "other"))
                        .statusCode())
                .isEqualTo(201);

        assertThat(call(mara.token(), "DELETE", "/api/v1/me?confirm=true", null).statusCode())
                .isEqualTo(204);

        assertThat(jdbc.queryForList("SELECT blocker_id::text || '>' || blocked_id::text FROM blocks", String.class))
                .as("only the block between the others is left")
                .containsExactly(ioana.id() + ">" + andrei.id());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM reports WHERE reporter_id = ?", Integer.class, mara.id()))
                .as("the reports she made")
                .isZero();
        assertThat(jdbc.queryForList("SELECT reporter_id::text, reported_id::text FROM reports ORDER BY created_at"))
                .as("reports about her are kept for now, no longer linked to the account")
                .hasSize(2)
                .anySatisfy(r -> {
                    assertThat(r.get("reporter_id")).isEqualTo(andrei.id().toString());
                    assertThat(r.get("reported_id")).isNull();
                })
                .anySatisfy(r ->
                        assertThat(r.get("reporter_id")).isEqualTo(ioana.id().toString()));
    }

    // ================================================================ suspension

    @Test
    void suspendingEndsSessionsStopsSignInAndCancelsFutureGames() throws Exception {
        Person cristi = person("cristi", "en");
        String refreshToken =
                signIn("cristi@example.com", PASSWORD).get("refreshToken").asString();

        JsonNode upcoming = create(cristi, football(tomorrow, "19:00", true, "fwd"));
        ok(joinByLink(mara, upcoming, "mid"));
        ok(ask(ioana, upcoming, "fwd"));
        JsonNode started = create(cristi, singles(tomorrow, "10:00"));
        moveToThePast(started);
        JsonNode andreis = create(andrei, singles(tomorrow, "18:00"));
        ok(ask(cristi, andreis, null));
        ok(call(mara.token(), "POST", "/api/v1/me/notifications/read", json.createObjectNode()));
        ok(call(ioana.token(), "POST", "/api/v1/me/notifications/read", json.createObjectNode()));

        // Only the team.
        assertProblem(suspend(mara, cristi, "Not my call"), 403, "forbidden");
        assertProblem(reinstate(mara, cristi), 403, "forbidden");
        assertProblem(suspend(tudor, cristi, "   "), 400, "validation");
        assertProblem(
                call(
                        tudor.token(),
                        "POST",
                        "/api/v1/players/" + UUID.randomUUID() + "/suspend",
                        json.createObjectNode().put("note", "Nobody")),
                404,
                "player-not-found");
        assertThat(ok(call(cristi.token(), "GET", "/api/v1/me", null)).get("id").asString())
                .isEqualTo(cristi.id().toString());

        JsonNode suspension = ok(suspend(tudor, cristi, "Two reports of insults in chat, checked by the team."));
        assertThat(suspension.get("userId").asString()).isEqualTo(cristi.id().toString());
        assertThat(suspension.get("gamesCancelled").asInt()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT note FROM suspensions WHERE user_id = ?", String.class, cristi.id()))
                .isEqualTo("Two reports of insults in chat, checked by the team.");

        // The game ahead is cancelled with the usual notification; the one under way and his request elsewhere stay.
        assertThat(ok(detail(mara, upcoming)).get("status").asString()).isEqualTo("cancelled");
        assertThat(notificationTypes(mara)).contains("game_cancelled");
        assertThat(notificationTypes(ioana)).as("requesters are told too").contains("game_cancelled");
        assertThat(jdbc.queryForObject(
                        "SELECT status FROM games WHERE id = ?::uuid",
                        String.class,
                        started.get("id").asString()))
                .isEqualTo("scheduled");
        assertThat(ok(detail(andrei, andreis)).get("requests"))
                .singleElement()
                .satisfies(r -> assertThat(r.get("player").get("userId").asString())
                        .isEqualTo(cristi.id().toString()));

        // Every session ends, and signing in again is refused.
        assertProblem(call(cristi.token(), "GET", "/api/v1/me", null), 401, "unauthorized");
        HttpResponse<String> refreshed = refresh(refreshToken);
        assertProblem(refreshed, 403, "account-suspended");
        assertThat(json.readTree(refreshed.body()).get("title").asString()).isEqualTo("Account suspended");
        assertThat(json.readTree(refreshed.body()).get("detail").asString())
                .isEqualTo("This account is suspended, so you cannot sign in.");
        assertProblem(
                appPost("/api/v1/auth/sign-in", credentials("cristi@example.com", PASSWORD)), 403, "account-suspended");
        assertProblem(
                appPost("/api/v1/auth/sign-in", credentials("cristi@example.com", "not-the-password")),
                401,
                "invalid-credentials");

        // Suspending twice is fine and changes nothing.
        JsonNode again = ok(suspend(tudor, cristi, "Again"));
        assertThat(again.get("suspendedAt").asString())
                .isEqualTo(suspension.get("suspendedAt").asString());
        assertThat(again.get("gamesCancelled").asInt()).isZero();

        // Reinstating lets him in again; the cancelled game stays cancelled and the old session stays ended.
        assertThat(reinstate(tudor, cristi).statusCode()).isEqualTo(204);
        assertThat(reinstate(tudor, cristi).statusCode())
                .as("lifting twice is fine")
                .isEqualTo(204);
        JsonNode session = signIn("cristi@example.com", PASSWORD);
        assertThat(ok(call(session.get("accessToken").asString(), "GET", "/api/v1/me", null))
                        .get("id")
                        .asString())
                .isEqualTo(cristi.id().toString());
        assertThat(ok(detail(mara, upcoming)).get("status").asString()).isEqualTo("cancelled");
        assertProblem(refresh(refreshToken), 401, "invalid-token");
        assertThat(refresh(session.get("refreshToken").asString()).statusCode()).isEqualTo(200);
    }

    @Test
    void aSuspendedGoogleAccountCannotSignInWithGoogle() throws Exception {
        HttpResponse<String> first = google();
        assertThat(first.statusCode()).as(first.body()).isEqualTo(200);
        UUID id = UUID.fromString(
                json.readTree(first.body()).get("user").get("id").asString());
        Person ioanaM =
                new Person(json.readTree(first.body()).get("accessToken").asString(), id);

        ok(suspend(tudor, ioanaM, "Spam in every chat."));
        assertProblem(google(), 403, "account-suspended");

        assertThat(reinstate(tudor, ioanaM).statusCode()).isEqualTo(204);
        assertThat(google().statusCode()).isEqualTo(200);
    }

    // ================================================================ helpers

    HttpResponse<String> report(Person who, ObjectNode body) throws Exception {
        return call(who.token(), "POST", "/api/v1/reports", body);
    }

    HttpResponse<String> block(Person who, Person whom) throws Exception {
        return call(who.token(), "PUT", "/api/v1/me/blocks/" + whom.id(), null);
    }

    HttpResponse<String> unblock(Person who, Person whom) throws Exception {
        return call(who.token(), "DELETE", "/api/v1/me/blocks/" + whom.id(), null);
    }

    HttpResponse<String> suspend(Person team, Person whom, String note) throws Exception {
        return call(
                team.token(),
                "POST",
                "/api/v1/players/" + whom.id() + "/suspend",
                json.createObjectNode().put("note", note));
    }

    HttpResponse<String> reinstate(Person team, Person whom) throws Exception {
        return call(team.token(), "POST", "/api/v1/players/" + whom.id() + "/reinstate", null);
    }

    JsonNode profile(Person viewer, Person whom) throws Exception {
        return ok(call(viewer.token(), "GET", "/api/v1/players/" + whom.id() + "?sportId=tennis", null));
    }

    HttpResponse<String> invitePage(Person viewer, JsonNode game) throws Exception {
        return call(
                viewer.token(),
                "GET",
                "/api/v1/public/invites/" + game.get("code").asString(),
                null);
    }

    /** Sends a chat message in the game's chat and returns it. */
    JsonNode say(Person who, JsonNode game, String text) throws Exception {
        String chatId = ok(call(
                        who.token(), "GET", "/api/v1/games/" + game.get("id").asString() + "/chat", null))
                .get("id")
                .asString();
        return ok(call(
                who.token(),
                "POST",
                "/api/v1/chats/" + chatId + "/messages",
                json.createObjectNode().put("text", text)));
    }

    List<String> openGames(Person who) throws Exception {
        return ids(ok(call(who.token(), "GET", "/api/v1/open-games", null)));
    }

    List<String> feedGames(Person who) throws Exception {
        return ids(ok(call(who.token(), "GET", "/api/v1/feed/games", null)));
    }

    void insertTennisProfile(Person who) {
        jdbc.update(
                "INSERT INTO sport_profiles (id, user_id, sport_id) VALUES (gen_random_uuid(), ?, 'tennis')", who.id());
    }

    /** Find a match: tennis in Cluj-Napoca tomorrow evening, without a location. */
    JsonNode sentRequest(Person who) throws Exception {
        ObjectNode r = json.createObjectNode();
        r.put("sportId", "tennis").put("cityId", "cluj").put("distanceKm", 5).putNull("near");
        r.putArray("days").add(tomorrow.toString());
        r.put("perDay", false);
        r.putArray("timeWindowIds").add("evening");
        r.putArray("hoursByDay");
        HttpResponse<String> sent = call(who.token(), "POST", "/api/v1/me/match-requests", r);
        assertThat(sent.statusCode()).as(sent.body()).isEqualTo(201);
        return json.readTree(sent.body());
    }

    List<String> matchIds(Person who, JsonNode request) throws Exception {
        List<String> ids = new ArrayList<>();
        ok(call(
                        who.token(),
                        "GET",
                        "/api/v1/me/match-requests/" + request.get("id").asString() + "/matches",
                        null))
                .get("items")
                .forEach(m -> ids.add(m.get("game").get("id").asString()));
        return ids;
    }

    int matchCount(Person who, JsonNode request) throws Exception {
        return ok(call(
                        who.token(),
                        "GET",
                        "/api/v1/me/match-requests/" + request.get("id").asString(),
                        null))
                .get("matchCount")
                .asInt();
    }

    List<String> matchNotifications(Person who) throws Exception {
        return notificationTypes(who).stream()
                .filter(t -> t.equals("match_found"))
                .toList();
    }

    List<String> notificationTypes(Person who) throws Exception {
        List<String> types = new ArrayList<>();
        ok(call(who.token(), "GET", "/api/v1/me/notifications", null))
                .get("items")
                .forEach(n -> types.add(n.get("type").asString()));
        return types;
    }

    static List<String> ids(JsonNode page) {
        List<String> ids = new ArrayList<>();
        page.get("items").forEach(i -> ids.add(i.get("id").asString()));
        return ids;
    }

    static List<String> names(JsonNode page) {
        List<String> names = new ArrayList<>();
        page.get("items").forEach(i -> names.add(i.get("firstName").asString()));
        return names;
    }

    static List<String> fieldNames(JsonNode node) {
        List<String> names = new ArrayList<>();
        node.properties().forEach(e -> names.add(e.getKey()));
        return names;
    }

    // ---------------------------------------------------------------- sign-in

    HttpResponse<String> appPost(String path, String body) throws Exception {
        return send(HttpRequest.newBuilder(url(path))
                .header("Content-Type", "application/json")
                .header("Courtal-Session", "body")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build());
    }

    static String credentials(String email, String password) {
        return "{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}";
    }

    JsonNode signIn(String email, String password) throws Exception {
        return ok(appPost("/api/v1/auth/sign-in", credentials(email, password)));
    }

    HttpResponse<String> refresh(String refreshToken) throws Exception {
        return appPost("/api/v1/auth/refresh", "{\"refreshToken\":\"" + refreshToken + "\"}");
    }

    /** Signs in with Google as Ioana Marin, ioana.m@example.com, with a verified email. */
    HttpResponse<String> google() throws Exception {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .issuer("https://accounts.google.com")
                .audience(GOOGLE_CLIENT_ID)
                .subject("google-sub-170")
                .claim("email", "ioana.m@example.com")
                .claim("email_verified", true)
                .claim("given_name", "Ioana")
                .claim("family_name", "Marin")
                .issueTime(new Date())
                .expirationTime(Date.from(Instant.now().plusSeconds(600)))
                .build();
        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.RS256), claims);
        jwt.sign(new RSASSASigner(GOOGLE_KEYS.getPrivate()));
        return appPost("/api/v1/auth/google", "{\"idToken\":\"" + jwt.serialize() + "\"}");
    }

    static KeyPair rsa() {
        try {
            KeyPairGenerator gen = KeyPairGenerator.getInstance("RSA");
            gen.initialize(2048);
            return gen.generateKeyPair();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    // ---------------------------------------------------------------- Mailpit

    static URI mailpit(String path) {
        return URI.create("http://" + MAILPIT.getHost() + ":" + MAILPIT.getMappedPort(8025) + path);
    }

    void clearInbox() throws Exception {
        send(HttpRequest.newBuilder(mailpit("/api/v1/messages")).DELETE().build());
    }

    /** The emails to this address, newest first, once there are at least {@code count}; waits up to 10 seconds. */
    List<JsonNode> emailsTo(String address, int count) throws Exception {
        long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (System.nanoTime() < deadline) {
            JsonNode list = json.readTree(send(HttpRequest.newBuilder(mailpit("/api/v1/search?query=to:" + address))
                                    .build())
                            .body())
                    .get("messages");
            if (list != null && list.size() >= count) {
                List<JsonNode> emails = new ArrayList<>();
                for (JsonNode summary : list) {
                    emails.add(json.readTree(send(HttpRequest.newBuilder(mailpit("/api/v1/message/"
                                            + summary.get("ID").asString()))
                                    .build())
                            .body()));
                }
                return emails;
            }
            Thread.sleep(200);
        }
        throw new AssertionError("Fewer than " + count + " emails arrived for " + address);
    }
}
