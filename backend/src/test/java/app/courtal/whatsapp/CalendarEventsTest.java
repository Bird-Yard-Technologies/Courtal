package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.courtal.IntegrationTest;
import app.courtal.common.error.ApiException;
import app.courtal.management.Availability;
import app.courtal.management.Availability.Interval;
import app.courtal.management.CalendarBookings;
import app.courtal.management.CalendarEventDispatcher;
import app.courtal.management.CalendarStore;
import app.courtal.management.PlayersToCall;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * An admin's change to a WhatsApp booking reaches the player (COURTAL-244): cancelling and moving, once each; nothing
 * for other changes or for a change that failed; and an event waiting through a restart is delivered after it.
 */
class CalendarEventsTest extends IntegrationTest {

    static final FakeMeta META = new FakeMeta();
    static final String PHONE = "40700000001";

    @DynamicPropertySource
    static void meta(DynamicPropertyRegistry registry) {
        registry.add("courtal.whatsapp.graph-url", META::url);
        registry.add("courtal.whatsapp.templates.moved", () -> "booking_moved");
        registry.add("courtal.whatsapp.templates.cancelled", () -> "booking_cancelled");
    }

    @AfterAll
    static void stop() {
        META.close();
    }

    @Autowired
    CalendarStore store;

    @Autowired
    CalendarBookings bookings;

    @Autowired
    CalendarEventDispatcher dispatcher;

    @Autowired
    InAppCalendar calendar;

    @Autowired
    WhatsAppChats chats;

    @Autowired
    PlayersToCall toCall;

    @Autowired
    Inbox inbox;

    @Autowired
    Bot bot;

    @Autowired
    JsonMapper json;

    @Autowired
    JdbcTemplate jdbc;

    private UUID venue;
    private UUID one;
    private UUID two;
    private final LocalDate day = LocalDate.now(Availability.ZONE).plusDays(3);

    private Instant at(String time) {
        return day.atTime(LocalTime.parse(time)).atZone(Availability.ZONE).toInstant();
    }

    @BeforeEach
    void venue() {
        // What an earlier test left waiting.
        dispatcher.dispatch();
        META.clear();
        venue = store.createVenue("e-" + UUID.randomUUID().toString().substring(0, 8), "Baza Gheorgheni", null);
        one = store.addCourt(venue, "Teren 1", List.of("tennis"), null, null, 100);
        two = store.addCourt(venue, "Teren 2", List.of("tennis"), null, null, 100);
        Map<Integer, List<Interval>> hours = new HashMap<>();
        for (int d = 1; d <= 7; d++) {
            hours.put(d, List.of(new Interval(8 * 60, 22 * 60)));
        }
        store.setOpeningHours(venue, null, hours);
        store.setWhatsApp(venue, true);
        wrote(Duration.ofHours(1));
    }

    private CalendarStore.Booking whatsappBooking(String time) {
        VenueCalendar.Outcome o = calendar.book(
                venue,
                new VenueCalendar.NewBooking("tennis", at(time), 60, "Andrei", "+40700000001"),
                UUID.randomUUID());
        return store.booking(o.booking().id()).orElseThrow();
    }

    /** The player wrote to the bot this long ago. */
    private void wrote(Duration ago) {
        chats.with(PHONE, "ro", chat -> {});
        jdbc.update(
                "UPDATE whatsapp_chats SET last_message_at = ? WHERE phone = ?",
                Timestamp.from(Instant.now().minus(ago)),
                PHONE);
    }

    private void move(CalendarStore.Booking b) {
        bookings.change(
                venue,
                b.id(),
                new CalendarBookings.BookingChange(b.version(), null, null, two, null, at("20:00"), null, null, null));
    }

    private List<String> values(JsonNode template) {
        List<String> values = new ArrayList<>();
        template.path("components")
                .path(0)
                .path("parameters")
                .forEach(v -> values.add(v.path("text").asString()));
        return values;
    }

    private List<String> texts() {
        return META.sent().stream()
                .map(s -> s.body().path("interactive").path("body").path("text").asString())
                .toList();
    }

    @Test
    void aBookingBroughtBackIsToldAndLaterTheStaffCall() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        bookings.cancel(venue, b.id(), b.version());
        dispatcher.dispatch();
        bookings.restore(venue, b.id(), b.version() + 1);
        dispatcher.dispatch();
        assertThat(texts()).hasSize(2);
        assertThat(texts().getLast()).startsWith("Rezervarea ta la Baza Gheorgheni e din nou valabilă: Teren 1");

        // A day after the player's last message, only a call reaches them.
        wrote(Duration.ofHours(30));
        bookings.cancel(venue, b.id(), b.version() + 2);
        bookings.restore(venue, b.id(), b.version() + 3);
        dispatcher.dispatch();
        assertThat(toCall.of(venue))
                .singleElement()
                .satisfies(p -> assertThat(p.change()).isEqualTo("restored"));
    }

    /** The player's message or tap, and what the bot answered. */
    private String say(String text, String choice) {
        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), PHONE, "Andrei", text, choice));
        JsonNode body = META.sent().getLast().body();
        return body.path("interactive")
                .path("body")
                .path("text")
                .asString(body.path("text").path("body").asString());
    }

    private String status(CalendarStore.Booking b) {
        return store.booking(b.id()).orElseThrow().status();
    }

    /** The player's bookings at this test's venue; other tests leave theirs at their own. */
    private int bookedHere() {
        return jdbc.queryForObject(
                "SELECT count(*) FROM court_bookings WHERE venue_id = ? AND status = 'confirmed'",
                Integer.class,
                venue);
    }

    /** COURTAL-392. */
    @Test
    void aTypedYesAfterTheVenueWroteOnlyRepeatsTheQuestion() {
        CalendarStore.Booking early = whatsappBooking("10:00");
        CalendarStore.Booking late = whatsappBooking("19:00");
        String question = say("Anulează", "c:" + early.id());
        assertThat(question).startsWith("Anulez rezervarea: ");
        move(late);
        dispatcher.dispatch();
        assertThat(texts().getLast()).startsWith("Baza Gheorgheni a mutat rezervarea");

        assertThat(say("da", null)).isEqualTo(question);
        assertThat(status(early)).isEqualTo("confirmed");
        assertThat(say("ok", null)).startsWith("Am anulat");
        assertThat(status(early)).isEqualTo("cancelled");
    }

    @Test
    void aSummaryIsShownAgainAfterTheVenueWroteAndItsButtonStillBooks() {
        CalendarStore.Booking late = whatsappBooking("19:00");
        chats.with(PHONE, "ro", chat -> {
            chat.restart(false);
            chat.name = "Andrei";
            chat.venueId = venue;
            chat.sportId = "tennis";
            chat.day = day;
            chat.lengthMinutes = 60;
            chat.startsAt = at("12:00");
            chat.bookingKey = UUID.randomUUID();
            chat.toldRon = 100;
            chat.toldCourt = "Teren 1";
            chat.step = Chat.Step.CONFIRM;
        });
        move(late);
        dispatcher.dispatch();
        String summary = say("da", null);
        assertThat(summary).contains("12:00-13:00");
        String book = META.sent()
                .getLast()
                .body()
                .at("/interactive/action/buttons/0/reply/id")
                .asString();
        assertThat(book).startsWith("ok:");
        assertThat(bookedHere()).isEqualTo(1);

        bookings.cancel(venue, late.id(), late.version() + 1);
        dispatcher.dispatch();
        // The question's own button can only mean the question.
        assertThat(say("Rezervă", book)).startsWith("Gata, ai rezervat");
        assertThat(bookedHere()).isEqualTo(1);
    }

    @Test
    void aQuestionThatWaitsIsRepeatedWithTheSameButtons() {
        CalendarStore.Booking late = whatsappBooking("19:00");
        UUID key = UUID.randomUUID();
        chats.with(PHONE, "ro", chat -> chat.pending = new Chat.Pending(key, "leave_game", Map.of(), "Ieși din meci?"));
        move(late);
        dispatcher.dispatch();
        assertThat(say("da", null)).isEqualTo("Ieși din meci?");
        assertThat(META.sent().getLast().body().toString()).contains("ga:" + key);
    }

    /** COURTAL-414: the player never heard of 20:00. */
    @Test
    void aBookingMovedAndCancelledAtOnceIsCancelledAtTheHourThePlayerKnows() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        move(b);
        bookings.cancel(venue, b.id(), b.version() + 1);

        dispatcher.dispatch();

        assertThat(texts())
                .singleElement()
                .satisfies(text -> assertThat(text)
                        .startsWith("Baza Gheorgheni a anulat rezervarea pentru Teren 1")
                        .contains("19:00-20:00")
                        .doesNotContain("20:00-21:00"));
        dispatcher.dispatch();
        assertThat(texts()).as("nothing about the move").hasSize(1);
    }

    @Test
    void thePlayersOwnMoveIsNotToldAsTheVenues() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        move(b);
        VenueCalendar.Booking now = calendar.upcoming("+" + PHONE).stream()
                .filter(mine -> mine.id().equals(b.id()))
                .findFirst()
                .orElseThrow();
        assertThat(calendar.move(now, at("12:00"), 60, "+" + PHONE, null, UUID.randomUUID())
                        .booking())
                .isNotNull();

        dispatcher.dispatch();

        assertThat(texts()).isEmpty();
    }

    @Test
    void aBookingThatIsOverIsCancelledWithoutAWord() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        jdbc.update(
                "UPDATE court_bookings SET starts_at = now() - interval '3 hours', ends_at = now() - interval '2 hours' "
                        + "WHERE id = ?",
                b.id());
        bookings.cancel(venue, b.id(), b.version());

        dispatcher.dispatch();

        assertThat(texts()).isEmpty();
    }

    /** After the venue's message, a question is about that booking and not about the last venue looked at. */
    @Test
    void aQuestionAfterTheVenueWroteIsAboutItsBooking() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        whatsappBooking("10:00");
        move(b);
        dispatcher.dispatch();
        say("cat costa?", null);
        assertThat(texts()).anySatisfy(text -> assertThat(text).startsWith("Baza Gheorgheni a mutat"));
        assertThat(META.sent().stream().map(s -> s.body().toString()))
                .anySatisfy(sent ->
                        assertThat(sent).contains("Rezervarea ta, Teren 2").contains("20:00-21:00"));
        assertThat(say("schimba ora", null)).startsWith("La ce oră o muți");
    }

    @Test
    void aCancelReachesThePlayerOnce() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        bookings.cancel(venue, b.id(), b.version());

        dispatcher.dispatch();
        dispatcher.dispatch();

        assertThat(texts()).hasSize(1);
        assertThat(texts().getFirst()).startsWith("Baza Gheorgheni a anulat rezervarea pentru Teren 1");
        assertThat(META.sent().getFirst().body().path("to").asString()).isEqualTo("40700000001");
        // The next step is one tap away: another time there, or what they still have.
        assertThat(buttons()).containsExactly("v:" + venue, "menu:mine");
    }

    @Test
    void aMoveSaysWhenItIsNowAndWhenItWas() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        bookings.change(
                venue,
                b.id(),
                new CalendarBookings.BookingChange(b.version(), null, null, two, null, at("20:00"), null, null, null));

        dispatcher.dispatch();

        assertThat(texts())
                .singleElement()
                .satisfies(t -> assertThat(t)
                        .startsWith("Baza Gheorgheni a mutat rezervarea: acum Teren 2,")
                        .contains("20:00-21:00")
                        .contains("Înainte era Teren 1,")
                        .contains("19:00-20:00"));
        assertThat(buttons()).containsExactly("c:" + b.id(), "menu:mine");
    }

    /** COURTAL-410. */
    @Test
    void aMoveCorrectedAtOnceIsOneMessageOrNone() {
        UUID one = store.booking(whatsappBooking("19:00").id()).orElseThrow().id();
        CalendarStore.Booking b = store.booking(one).orElseThrow();
        UUID first = b.courtId();
        move(b);
        bookings.change(
                venue,
                one,
                new CalendarBookings.BookingChange(
                        b.version() + 1, null, null, null, null, at("21:00"), null, null, null));
        dispatcher.dispatch();
        assertThat(texts())
                .singleElement()
                .satisfies(t -> assertThat(t).contains("21:00-22:00").contains("19:00-20:00"));

        // To another hour and back: they never knew.
        bookings.change(
                venue,
                one,
                new CalendarBookings.BookingChange(
                        b.version() + 2, null, null, first, null, at("19:00"), null, null, null));
        bookings.change(
                venue,
                one,
                new CalendarBookings.BookingChange(
                        b.version() + 3, null, null, two, null, at("21:00"), null, null, null));
        dispatcher.dispatch();
        assertThat(texts()).hasSize(1);
        assertThat(waiting()).isZero();
    }

    /** COURTAL-371. */
    @Test
    void aMoveSaysANewPriceAndOffersNoCancellingThatIsTooLate() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        bookings.change(
                venue,
                b.id(),
                new CalendarBookings.BookingChange(b.version(), null, null, null, null, null, 120, null, null));
        dispatcher.dispatch();
        assertThat(texts()).singleElement().asString().contains(" Prețul e acum 200 de lei.");

        META.clear();
        // The whole week before it is too late here.
        jdbc.update("UPDATE managed_venues SET cancel_notice_minutes = 10080 WHERE id = ?", venue);
        bookings.change(
                venue,
                b.id(),
                new CalendarBookings.BookingChange(
                        b.version() + 1, null, null, null, null, at("10:00"), null, null, null));
        dispatcher.dispatch();
        assertThat(texts())
                .singleElement()
                .asString()
                .doesNotContain("Prețul")
                .endsWith(" E prea aproape de începere ca să o poți anula aici. Sună la Baza Gheorgheni.");
        assertThat(buttons()).containsExactly("menu:mine");
    }

    private List<String> buttons() {
        List<String> ids = new java.util.ArrayList<>();
        META.sent()
                .getFirst()
                .body()
                .path("interactive")
                .path("action")
                .path("buttons")
                .forEach(x -> ids.add(x.path("reply").path("id").asString()));
        return ids;
    }

    @Test
    void aNameAPaymentOrAnAdminsOwnBookingSendNothing() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        CalendarStore.Booking named = bookings.change(
                venue,
                b.id(),
                new CalendarBookings.BookingChange(b.version(), "Andrei P.", null, null, null, null, null, true, null));
        CalendarStore.Booking manual =
                bookings.add(venue, "Ionescu D.", "0700 000 222", one, null, at("10:00"), 60, false);
        bookings.cancel(venue, manual.id(), manual.version());

        dispatcher.dispatch();

        assertThat(named.paid()).isTrue();
        assertThat(texts()).isEmpty();
    }

    @Test
    void aChangeThatFailsMakesNoEvent() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        bookings.add(venue, "Taken", null, two, null, at("19:00"), 60, false);
        assertThatThrownBy(() -> bookings.change(
                        venue,
                        b.id(),
                        new CalendarBookings.BookingChange(b.version(), null, null, two, null, null, null, null, null)))
                .isInstanceOf(ApiException.class);

        dispatcher.dispatch();

        assertThat(texts()).isEmpty();
        assertThat(waiting()).isZero();
    }

    @Test
    void anEventWaitingThroughARestartIsDeliveredAfterIt() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        bookings.cancel(venue, b.id(), b.version());
        // The change is saved with its event; the app stops before handing it on.
        assertThat(waiting()).isEqualTo(1);

        dispatcher.dispatch();

        assertThat(texts()).hasSize(1);
        assertThat(waiting()).isZero();
    }

    // ---------------------------------------------------------------- a day after their last message (COURTAL-281)

    @Test
    void aDayAfterTheirLastMessageAChangeGoesAsAnApprovedTemplate() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        wrote(Duration.ofHours(25));
        move(b);
        dispatcher.dispatch();

        JsonNode t = META.sent().getFirst().body().path("template");
        assertThat(t.path("name").asString()).isEqualTo("booking_moved");
        assertThat(t.path("language").path("code").asString()).isEqualTo("ro");
        assertThat(values(t)).hasSize(3).first().isEqualTo("Baza Gheorgheni");
        assertThat(values(t).get(1)).startsWith("Teren 2, ").endsWith("20:00-21:00");
        assertThat(values(t).get(2)).startsWith("Teren 1, ").endsWith("19:00-20:00");

        META.clear();
        bookings.cancel(venue, b.id(), b.version() + 1);
        dispatcher.dispatch();

        t = META.sent().getFirst().body().path("template");
        assertThat(t.path("name").asString()).isEqualTo("booking_cancelled");
        assertThat(values(t)).hasSize(2);
        assertThat(toCall.of(venue)).isEmpty();
    }

    @Test
    void whenItKeepsFailingTheStaffSeeWhomToCall() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        move(b);
        META.refuse(3);

        dispatcher.dispatch();
        dispatcher.dispatch();
        // It may still get through.
        assertThat(toCall.of(venue)).isEmpty();
        dispatcher.dispatch();
        dispatcher.dispatch();

        assertThat(META.sent()).hasSize(3);
        assertThat(toCall.of(venue)).singleElement().satisfies(p -> {
            assertThat(p.bookingId()).isEqualTo(b.id());
            assertThat(p.change()).isEqualTo("moved");
            assertThat(p.phone()).isEqualTo("+" + PHONE);
            assertThat(p.courtName()).isEqualTo("Teren 2");
        });

        toCall.called(UUID.randomUUID(), b.id());
        assertThat(toCall.of(venue)).hasSize(1);
        toCall.called(venue, b.id());
        assertThat(toCall.of(venue)).isEmpty();
    }

    @Test
    void onlyTheLastChangeCounts() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        move(b);
        META.refuse(3);
        dispatcher.dispatch();
        dispatcher.dispatch();
        dispatcher.dispatch();
        assertThat(toCall.of(venue)).hasSize(1);

        // They hear about the cancel, so there is nothing left to say about the move.
        bookings.cancel(venue, b.id(), b.version() + 1);
        dispatcher.dispatch();

        assertThat(toCall.of(venue)).isEmpty();
    }

    @Test
    void aMessageMetaCouldNotDeliverAfterAllIsForTheStaffToo() {
        CalendarStore.Booking b = whatsappBooking("19:00");
        bookings.cancel(venue, b.id(), b.version());
        dispatcher.dispatch();
        assertThat(toCall.of(venue)).isEmpty();

        String status = """
                {"entry":[{"changes":[{"value":{"statuses":[{"id":"wamid.sent","status":"%s"}]}}]}]}
                """;
        inbox.accept(json.readTree(status.formatted("delivered")));
        assertThat(toCall.of(venue)).isEmpty();
        inbox.accept(json.readTree(status.formatted("failed")));

        assertThat(toCall.of(venue))
                .singleElement()
                .satisfies(p -> assertThat(p.change()).isEqualTo("cancelled"));
    }

    @Test
    void aPlayerWithAnAccountHearsItInCourtalInstead() {
        UUID ana = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO users (id, email, first_name, language) VALUES (?, ?, 'Ana', 'en')",
                ana,
                "ana." + ana + "@example.com");
        CalendarStore.Booking b = whatsappBooking("19:00");
        jdbc.update("INSERT INTO whatsapp_links (user_id, phone, linked_at) VALUES (?, ?, now())", ana, PHONE);
        try {
            bookings.cancel(venue, b.id(), b.version());
            META.refuse(3);
            dispatcher.dispatch();
            dispatcher.dispatch();
            dispatcher.dispatch();

            assertThat(jdbc.queryForList("SELECT type FROM notifications WHERE user_id = ?", String.class, ana))
                    .containsExactly("court_booking_cancelled");
            assertThat(toCall.of(venue)).isEmpty();
        } finally {
            jdbc.update("DELETE FROM users WHERE id = ?", ana);
        }
    }

    private int waiting() {
        return jdbc.queryForObject(
                "SELECT count(*) FROM calendar_events e JOIN court_bookings b ON b.id = e.booking_id"
                        + " WHERE b.venue_id = ? AND e.delivered_at IS NULL",
                Integer.class,
                venue);
    }
}
