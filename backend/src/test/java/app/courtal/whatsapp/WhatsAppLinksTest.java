package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import app.courtal.ai.AiBudget;
import app.courtal.ai.AiPerson;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Linking a WhatsApp number to an account (COURTAL-273), from the app's link to the bot's answer: codes that were used,
 * are too old or never existed, a number that moves, and every way a link ends.
 */
class WhatsAppLinksTest extends IntegrationTest {

    static final FakeMeta META = new FakeMeta();
    static final String PHONE = "40722000111";
    static final String OTHER_PHONE = "40722000222";

    @DynamicPropertySource
    static void meta(DynamicPropertyRegistry registry) {
        registry.add("courtal.whatsapp.graph-url", META::url);
        registry.add("courtal.whatsapp.display-number", () -> "+40 700 000 000");
    }

    @AfterAll
    static void stop() {
        META.close();
    }

    record Player(String token, UUID id) {}

    @Autowired
    JsonMapper json;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    WhatsAppLinks links;

    @Autowired
    AiBudget budget;

    Player maria;
    Player vlad;

    @BeforeEach
    void players() throws Exception {
        META.clear();
        maria = signUp("maria.link@example.com", "Maria");
        vlad = signUp("vlad.link@example.com", "Vlad");
    }

    @AfterEach
    void cleanUp() {
        jdbc.update("DELETE FROM users");
        jdbc.update("DELETE FROM whatsapp_chats");
        jdbc.update("DELETE FROM ai_links");
        jdbc.update("DELETE FROM ai_usage");
    }

    private Player signUp(String email, String firstName) throws Exception {
        JsonNode s = json.readTree(send(HttpRequest.newBuilder(url("/api/v1/auth/sign-up"))
                        .header("Content-Type", "application/json")
                        .header("Courtal-Session", "body")
                        .POST(HttpRequest.BodyPublishers.ofString(
                                "{\"email\":\"" + email + "\",\"password\":\"a-long-enough-secret\"}"))
                        .build())
                .body());
        UUID id = UUID.fromString(s.get("user").get("id").asString());
        jdbc.update("UPDATE users SET first_name = ?, last_name = 'Secretescu' WHERE id = ?", firstName, id);
        return new Player(s.get("accessToken").asString(), id);
    }

    private HttpResponse<String> call(Player p, String method, String path) throws Exception {
        return send(HttpRequest.newBuilder(url(path))
                .header("Authorization", "Bearer " + p.token())
                .method(method, HttpRequest.BodyPublishers.noBody())
                .build());
    }

    /** The message the app's link types in, such as "Conectare K7M2Q9XD". */
    private String linkMessage(Player p) throws Exception {
        HttpResponse<String> r = call(p, "POST", "/api/v1/me/whatsapp/link");
        assertThat(r.statusCode()).as(r.body()).isEqualTo(200);
        String url = json.readTree(r.body()).get("url").asString();
        assertThat(url).matches("https://wa\\.me/40700000000\\?text=(Conectare|Connect)%20[2-9A-Z]{8}");
        return url.substring(url.indexOf("text=") + 5).replace("%20", " ");
    }

    private String write(String from, String text) throws Exception {
        return webhook(from, "\"type\":\"text\",\"text\":{\"body\":\"" + text + "\"}");
    }

    private String tap(String from, String id) throws Exception {
        return webhook(
                from,
                "\"type\":\"interactive\",\"interactive\":{\"type\":\"button_reply\",\"button_reply\":{\"id\":\"" + id
                        + "\",\"title\":\"x\"}}");
    }

    /** Sends the bot a message as Meta does, and returns the text of its answer. */
    private String webhook(String from, String content) throws Exception {
        String body = """
                {"object":"whatsapp_business_account","entry":[{"id":"1","changes":[{"field":"messages",
                "value":{"messaging_product":"whatsapp","metadata":{"display_phone_number":"1",
                "phone_number_id":"1553182047874589"},"contacts":[{"profile":{"name":"X"},"wa_id":"%s"}],
                "messages":[{"from":"%s","id":"%s","timestamp":"1765879200",%s}]}}]}]}
                """.formatted(from, from, "wamid." + UUID.randomUUID(), content);
        HttpResponse<String> r = send(HttpRequest.newBuilder(url("/api/v1/whatsapp/webhook"))
                .header("Content-Type", "application/json")
                .header(
                        "X-Hub-Signature-256",
                        Signatures.sign("test-app-secret", body.getBytes(StandardCharsets.UTF_8)))
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build());
        assertThat(r.statusCode()).isEqualTo(200);
        JsonNode sent = META.sent().getLast().body();
        return sent.path("text").path("body").asString("")
                + sent.path("interactive").path("body").path("text").asString("");
    }

    /** The id of the first button of the bot's last answer. */
    private String firstButton() {
        return META.sent()
                .getLast()
                .body()
                .path("interactive")
                .path("action")
                .path("buttons")
                .get(0)
                .path("reply")
                .path("id")
                .asString();
    }

    private void link(Player p, String phone) throws Exception {
        write(phone, linkMessage(p));
        assertThat(tap(phone, firstButton())).startsWith("Gata, numărul acesta e conectat");
    }

    private boolean linked(Player p) throws Exception {
        HttpResponse<String> r = call(p, "GET", "/api/v1/me/whatsapp");
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(r.body()).doesNotContain(PHONE).doesNotContain(OTHER_PHONE);
        assertThat(json.readTree(r.body()).get("available").asBoolean()).isTrue();
        return !json.readTree(r.body()).get("linkedAt").isNull();
    }

    @Test
    void theCodeLinksTheNumberItIsSentFromOnceThePlayerSaysYes() throws Exception {
        String message = linkMessage(maria);
        assertThat(write(PHONE, message))
                .startsWith("Conectez numărul acesta la contul Courtal „Maria”?")
                .contains("Dacă nu ai cerut tu asta în Courtal, alege Nu.")
                .doesNotContain("Secretescu")
                .doesNotContain("@");
        // Nothing yet: the code may have come from someone else.
        assertThat(linked(maria)).isFalse();
        String yes = firstButton();
        assertThat(tap(PHONE, yes)).startsWith("Gata, numărul acesta e conectat la contul tău Courtal.");
        assertThat(linked(maria)).isTrue();
        assertThat(links.phoneOf(maria.id())).contains(PHONE);
        assertThat(links.accountOf(PHONE)).contains(maria.id());

        // It works once: not again, and not from another number.
        assertThat(tap(OTHER_PHONE, yes)).startsWith("Codul acesta nu mai e valabil.");
        assertThat(write(OTHER_PHONE, message)).startsWith("Codul acesta nu mai e valabil.");
        assertThat(links.accountOf(OTHER_PHONE)).isEmpty();

        // The code is in no chat's history and stored nowhere as it is.
        String code = message.substring(message.indexOf(' ') + 1);
        assertThat(jdbc.queryForList("SELECT history::text FROM whatsapp_chats", String.class))
                .noneMatch(h -> h.contains(code));
        linkMessage(maria);
        assertThat(jdbc.queryForObject("SELECT code_hash FROM whatsapp_link_codes", String.class))
                .hasSize(64);
    }

    @Test
    void sayingNoLinksNothing() throws Exception {
        write(PHONE, linkMessage(vlad));
        assertThat(tap(PHONE, "wn")).isEqualTo("Bine, nu am schimbat nimic.");
        assertThat(linked(vlad)).isFalse();
    }

    @Test
    void anExpiredAMadeUpAndAReplacedCodeGetTheSameAnswer() throws Exception {
        String first = linkMessage(maria);
        String second = linkMessage(maria);
        String no = write(PHONE, first);
        assertThat(no).isEqualTo("Codul acesta nu mai e valabil. Cere altul în Courtal, din profilul tău.");
        assertThat(write(PHONE, "Conectare ABCD2345")).isEqualTo(no);

        write(PHONE, second);
        String yes = firstButton();
        jdbc.update("UPDATE whatsapp_link_codes SET expires_at = now() - interval '1 second'");
        assertThat(write(PHONE, second)).isEqualTo(no);
        assertThat(tap(PHONE, yes)).isEqualTo(no);
        assertThat(linked(maria)).isFalse();

        links.forgetOldCodes();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM whatsapp_link_codes", Integer.class))
                .isZero();
    }

    @Test
    void aNumberOfAnotherAccountMovesAfterAQuestionThatSaysSo() throws Exception {
        link(maria, PHONE);
        assertThat(write(PHONE, linkMessage(vlad)))
                .startsWith("Numărul acesta e conectat la alt cont Courtal. Îl mut la contul Courtal „Vlad”?")
                .doesNotContain("Maria");
        assertThat(linked(maria)).isTrue();
        tap(PHONE, firstButton());
        assertThat(linked(maria)).isFalse();
        assertThat(linked(vlad)).isTrue();

        // Another number for the same account takes the first one's place.
        link(vlad, OTHER_PHONE);
        assertThat(links.accountOf(PHONE)).isEmpty();
        assertThat(links.phoneOf(vlad.id())).contains(OTHER_PHONE);
    }

    @Test
    void theLinkIsRemovedInTheAppOrInTheChat() throws Exception {
        link(maria, PHONE);
        assertThat(call(maria, "DELETE", "/api/v1/me/whatsapp").statusCode()).isEqualTo(204);
        assertThat(linked(maria)).isFalse();
        // Fine when nothing is linked.
        assertThat(call(maria, "DELETE", "/api/v1/me/whatsapp").statusCode()).isEqualTo(204);
        assertThat(write(PHONE, "deconectare")).isEqualTo("Numărul acesta nu e conectat la un cont Courtal.");

        link(maria, PHONE);
        assertThat(write(PHONE, "Deconectare")).startsWith("Deconectez numărul acesta");
        assertThat(linked(maria)).isTrue();
        assertThat(tap(PHONE, "wu")).startsWith("Gata. Numărul acesta nu mai e conectat");
        assertThat(linked(maria)).isFalse();
    }

    @Test
    void aTypedYesAnswersTheQuestionAboutLinkingAndNothingElse() throws Exception {
        String message = linkMessage(maria);
        assertThat(write(PHONE, message)).startsWith("Conectez numărul acesta la");
        assertThat(jdbc.queryForObject(
                        "SELECT pending_action::text FROM whatsapp_chats WHERE phone = ?", String.class, PHONE))
                .as("the code itself is never kept")
                .contains("link_number")
                .doesNotContain(message.replaceAll(".* ", ""));
        // A newer code ends the one the question was about.
        String newer = linkMessage(maria);
        assertThat(write(PHONE, "da")).startsWith("Codul acesta nu mai e valabil.");
        assertThat(linked(maria)).isFalse();

        write(PHONE, newer);
        assertThat(write(PHONE, "da")).startsWith("Gata, numărul acesta e conectat");
        assertThat(linked(maria)).isTrue();

        // Another subject in between: the yes is not about unlinking any more.
        write(PHONE, "deconectare");
        write(PHONE, "meniu");
        write(PHONE, "da");
        assertThat(linked(maria)).isTrue();
        write(PHONE, "deconectare");
        assertThat(write(PHONE, "nu")).isEqualTo("Bine, nu am schimbat nimic.");
        assertThat(linked(maria)).isTrue();
        write(PHONE, "deconectare");
        assertThat(write(PHONE, "da")).startsWith("Gata. Numărul acesta nu mai e conectat");
        assertThat(linked(maria)).isFalse();
    }

    @Test
    void deletingTheAccountRemovesTheLinkAndTheCode() throws Exception {
        link(maria, PHONE);
        String yes = "wl:" + linkMessage(maria).replaceAll(".* ", "");
        assertThat(call(maria, "DELETE", "/api/v1/me?confirm=true").statusCode())
                .isEqualTo(204);
        assertThat(links.accountOf(PHONE)).isEmpty();
        assertThat(tap(PHONE, yes)).startsWith("Codul acesta nu mai e valabil.");
        links.forgetOldCodes();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM ai_links WHERE ended IS NULL", Integer.class))
                .isZero();
    }

    @Test
    void whatTheNumberSpentOnTheModelCountsForTheAccount() throws Exception {
        budget.spend(AiPerson.ofPhone(PHONE), 500_000);
        assertThat(budget.check(AiPerson.ofUser(maria.id())).allowed()).isTrue();
        link(maria, PHONE);
        assertThat(budget.check(AiPerson.ofUser(maria.id())).allowed()).isFalse();
        call(maria, "DELETE", "/api/v1/me/whatsapp");
        link(vlad, PHONE);
        assertThat(budget.check(AiPerson.ofUser(vlad.id())).allowed()).isFalse();
        assertThat(budget.check(AiPerson.ofUser(maria.id())).allowed()).isFalse();
    }

    @Test
    void twoAccountsAskingForOneNumberAtTheSameMoment_oneHasIt() throws Exception {
        List<String> codes = new ArrayList<>();
        for (Player p : List.of(maria, vlad)) {
            codes.add(linkMessage(p).replaceAll(".* ", ""));
        }
        CountDownLatch go = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            List<Future<Boolean>> done = codes.stream()
                    .map(c -> pool.submit(() -> {
                        go.await();
                        return links.link(c, PHONE).isPresent();
                    }))
                    .toList();
            go.countDown();
            for (Future<Boolean> d : done) {
                assertThat(d.get()).isTrue();
            }
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM whatsapp_links WHERE phone = ?", Integer.class, PHONE))
                .isEqualTo(1);
    }

    @Test
    void remindersAreTurnedOffInTheAppOrInTheChat() throws Exception {
        assertThat(reminders(maria)).isTrue();
        assertThat(setReminders(maria, false)).isEqualTo(409);
        link(maria, PHONE);
        assertThat(reminders(maria)).isTrue();

        assertThat(setReminders(maria, false)).isEqualTo(204);
        assertThat(setReminders(maria, false)).isEqualTo(204);
        assertThat(reminders(maria)).isFalse();
        assertThat(write(PHONE, "Pornește reamintirile")).startsWith("Gata. Îți reamintesc aici");
        assertThat(reminders(maria)).isTrue();

        assertThat(write(PHONE, "Fără reamintiri")).contains("Le primești în Courtal.");
        assertThat(reminders(maria)).isFalse();
        // Without the link, or with the next one, they come here again (COURTAL-389).
        write(PHONE, "deconectare");
        assertThat(tap(PHONE, "wu")).endsWith("De acum îți reamintesc de ele din nou aici.");
        link(maria, PHONE);
        assertThat(reminders(maria)).isTrue();
        // A number without an account has nowhere else to get them.
        assertThat(tap(OTHER_PHONE, "roff")).doesNotContain("Le primești în Courtal.");
    }

    private boolean reminders(Player p) throws Exception {
        return json.readTree(call(p, "GET", "/api/v1/me/whatsapp").body())
                .get("reminders")
                .asBoolean();
    }

    private int setReminders(Player p, boolean on) throws Exception {
        return send(HttpRequest.newBuilder(url("/api/v1/me/whatsapp/reminders"))
                        .header("Authorization", "Bearer " + p.token())
                        .header("Content-Type", "application/json")
                        .PUT(HttpRequest.BodyPublishers.ofString("{\"enabled\":" + on + "}"))
                        .build())
                .statusCode();
    }

    @Test
    void theAddressesNeedAnAccount() throws Exception {
        assertThat(get("/api/v1/me/whatsapp").statusCode()).isEqualTo(401);
    }
}
