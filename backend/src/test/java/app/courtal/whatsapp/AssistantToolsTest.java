package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import app.courtal.management.Availability.Interval;
import app.courtal.management.CalendarStore;
import app.courtal.management.DemoVenue;
import app.courtal.management.PlayerBookings;
import app.courtal.whatsapp.LanguageModel.ToolAnswer;
import app.courtal.whatsapp.LanguageModel.ToolCall;
import java.time.Clock;
import java.time.LocalTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** The same request gives the same result for an account and for its linked WhatsApp number (COURTAL-302). */
class AssistantToolsTest extends GameTestSupport {

    private static final String ANDREI = "40700000201";

    @Autowired
    GameTools games;

    @Autowired
    WhatsAppLinks links;

    @Autowired
    InAppCalendar calendar;

    @Autowired
    CalendarStore store;

    @Autowired
    PlayerBookings players;

    @Autowired
    Texts texts;

    private AssistantTools tools;
    private Person andrei;
    private UUID venue;
    private AssistantTools.Session onWhatsApp;
    private AssistantTools.Session inApp;

    @BeforeEach
    void aLinkedPlayerAndAVenue() throws Exception {
        tools = new AssistantTools(calendar, texts, Clock.systemUTC(), json, games);
        andrei = person("andrei", "ro");
        links.link(links.newCode(andrei.id()).code(), ANDREI);
        venue = store.createVenue("v-" + UUID.randomUUID().toString().substring(0, 8), "Baza de test", "clujana");
        store.addCourt(venue, "Teren 1", List.of("tennis"), "clay", false, 100);
        Map<Integer, List<Interval>> hours = new HashMap<>();
        for (int d = 1; d <= 7; d++) {
            hours.put(d, List.of(new Interval(8 * 60, 22 * 60)));
        }
        store.setOpeningHours(venue, null, hours);
        store.setAppBookings(venue, true);
        store.setWhatsApp(venue, true);
        // Only on WhatsApp for everyone but the team, so the two would differ.
        store.setWhatsApp(DemoVenue.ID, false);
        ask();
    }

    @AfterEach
    void theDemoVenueAsItWas() {
        store.setWhatsApp(DemoVenue.ID, true);
    }

    /** Two new requests: one from the number, one from the account. */
    private void ask() {
        String name = players.inApp(andrei.id()).name();
        Chat chat = new Chat(ANDREI, "ro", false);
        chat.name = name;
        onWhatsApp = tools.ofPhone(chat, UUID.randomUUID().toString(), "X");
        inApp = tools.ofAccount(
                andrei.id(), Chat.ofAccount("ro", name), UUID.randomUUID().toString());
    }

    @AfterEach
    void forget() {
        jdbc.update("DELETE FROM games");
        jdbc.update("DELETE FROM managed_venues WHERE id = ?", venue);
        jdbc.update("DELETE FROM ai_links");
    }

    private ToolAnswer run(AssistantTools.Session session, String tool, Map<String, Object> in) {
        return tools.run(session, new ToolCall("1", tool, in));
    }

    /** Runs a tool that changes nothing for both, and returns the answer they share. */
    private ToolAnswer both(String tool, Map<String, Object> in) {
        ToolAnswer answer = run(onWhatsApp, tool, in);
        assertThat(run(inApp, tool, in)).as(tool).isEqualTo(answer);
        return answer;
    }

    private UUID book(AssistantTools.Session session, String time) {
        VenueCalendar.Outcome o = session.calendar.book(
                venue,
                new VenueCalendar.NewBooking(
                        "tennis",
                        tomorrow.atTime(LocalTime.parse(time))
                                .atZone(Texts.ZONE)
                                .toInstant(),
                        60,
                        session.chat.name,
                        session.chat.e164()),
                UUID.randomUUID());
        assertThat(o.refusal()).isNull();
        return o.booking().id();
    }

    private Map<String, Object> to(UUID booking, String time) {
        return Map.of("booking_id", booking.toString(), "date", tomorrow.toString(), "start", time);
    }

    @Test
    void everythingThatOnlyLooksIsTheSame() {
        book(onWhatsApp, "10:00");
        book(inApp, "12:00");
        Map<String, Object> day = Map.of(
                "venue_id", venue.toString(), "date", tomorrow.toString(), "sport", "tennis", "length_minutes", 60);

        assertThat(both("find_venue", Map.of("name", "baza de test")).content()).contains(venue.toString());
        assertThat(both("free_times", day).content())
                .contains("11:00-12:00")
                .doesNotContain("10:00-11:00", "12:00-13:00");
        assertThat(both("venue_info", Map.of("venue_id", venue.toString())).content())
                .contains("Teren 1");
        // Both bookings, wherever they were made.
        assertThat(both("my_bookings", Map.of()).content()).contains("10:00-11:00", "12:00-13:00");
        both("my_games", Map.of());
        both("my_match_requests", Map.of());
        both("open_games", Map.of());
        assertThat(both("move_booking", to(UUID.randomUUID(), "15:00")).error()).isTrue();
        assertThat(both("no_such_tool", Map.of()).error()).isTrue();
        assertThat(tools.tools(inApp)).isEqualTo(tools.tools(onWhatsApp));
        assertThat(tools.context(inApp)).isEqualTo(tools.context(onWhatsApp));
    }

    @Test
    void aBookingMadeInOneIsMovedAndCancelledInTheOther() {
        for (boolean first : new boolean[] {true, false}) {
            UUID id = book(first ? onWhatsApp : inApp, "10:00");
            ask();
            AssistantTools.Session other = first ? inApp : onWhatsApp;
            // Half an hour later, over its own old time.
            assertThat(run(other, "move_booking", to(id, "10:30")).error()).isFalse();
            assertThat(other.proposal.text())
                    .startsWith("Am mutat rezervarea: acum Teren 1, ")
                    .contains("10:30-11:30, la Baza de test.")
                    .contains("10:00-11:00")
                    .endsWith("Prețul e 100 de lei.");
            assertThat(store.booking(id).orElseThrow().status()).isEqualTo("confirmed");

            ask();
            other = first ? inApp : onWhatsApp;
            assertThat(run(other, "cancel_booking", Map.of("booking_id", id.toString()))
                            .error())
                    .as("nobody was asked")
                    .isTrue();
            run(other, "propose_cancel", Map.of("booking_id", id.toString()));
            assertThat(other.proposal.kind()).isEqualTo(Assistant.Kind.PROPOSED_CANCEL);
            other.chat.pendingCancel = id;
            // The booking moved between the question and the yes (COURTAL-404).
            other.chat.pendingCancelStart =
                    store.booking(id).orElseThrow().startsAt().minusSeconds(3600);
            assertThat(run(other, "cancel_booking", Map.of("booking_id", id.toString()))
                            .content())
                    .contains("nothing was cancelled");
            assertThat(store.booking(id).orElseThrow().status()).isEqualTo("confirmed");
            other.chat.pendingCancel = id;
            other.chat.pendingCancelStart = store.booking(id).orElseThrow().startsAt();
            // The venue wrote after the question (COURTAL-392): the yes may be about that.
            other.chat.interrupted = true;
            assertThat(run(other, "cancel_booking", Map.of("booking_id", id.toString()))
                            .content())
                    .contains("Ask the question once more");
            other.chat.interrupted = false;
            run(other, "cancel_booking", Map.of("booking_id", id.toString()));
            assertThat(store.booking(id).orElseThrow().status()).isEqualTo("cancelled");
            ask();
        }
    }

    @Test
    void aTakenTimeIsRefusedWithTheFreeOnesAndABookingWaitsForTheSameAnswer() {
        UUID mine = book(onWhatsApp, "10:00");
        book(onWhatsApp, "15:00");
        assertThat(both("move_booking", to(mine, "15:00")).content()).contains("is not free", "11:00-12:00");
        both(
                "book",
                Map.of(
                        "venue_id",
                        venue.toString(),
                        "date",
                        tomorrow.toString(),
                        "start",
                        "18:00",
                        "sport",
                        "tennis",
                        "length_minutes",
                        60));
        assertThat(inApp.proposal).isEqualTo(onWhatsApp.proposal);
        assertThat(inApp.chat.startsAt).isEqualTo(onWhatsApp.chat.startsAt);
        assertThat(inApp.chat.step).isEqualTo(Chat.Step.CONFIRM);
    }

    @Test
    void eachHasTheVenuesThatTakeBookingsThere() {
        store.setAppBookings(venue, false);
        assertThat(run(inApp, "find_venue", Map.of("name", "baza de test")).content())
                .startsWith("No venue");
        assertThat(run(onWhatsApp, "find_venue", Map.of("name", "baza de test")).content())
                .contains(venue.toString());
        store.setAppBookings(venue, true);
        store.setWhatsApp(venue, false);
        assertThat(run(inApp, "find_venue", Map.of("name", "baza de test")).content())
                .contains(venue.toString());
    }

    @Test
    void aVenueIsFoundWithoutItsExactName() {
        jdbc.update("UPDATE managed_venues SET name = 'Clubul de Tenis „Enjoy”' WHERE id = ?", venue);
        for (String said : List.of("Enjoy", "la en joy", "engioi", "clubul Enjoi din Cluj")) {
            assertThat(both("find_venue", Map.of("name", said)).content())
                    .as(said)
                    .contains(venue.toString());
        }
        assertThat(both("find_venue", Map.of("name", "Wimbledon")).content())
                .contains("Clubul de Tenis „Enjoy”", "Never ask for the exact name")
                .doesNotContain(venue.toString());
        assertThat(tools.context(inApp)).contains("Venues that can be booked here:", "Clubul de Tenis „Enjoy”");
    }

    @Test
    void anotherPlayersBookingIsNeverTouched() throws Exception {
        UUID theirs = book(onWhatsApp, "10:00");
        Person mara = person("mara", "ro");
        AssistantTools.Session hers = tools.ofAccount(mara.id(), Chat.ofAccount("ro", "Mara"), "1");
        assertThat(run(hers, "my_bookings", Map.of()).content()).isEqualTo("The player has no upcoming bookings.");
        assertThat(run(hers, "move_booking", to(theirs, "15:00")).error()).isTrue();
        assertThat(run(hers, "propose_cancel", Map.of("booking_id", theirs.toString()))
                        .error())
                .isTrue();
        assertThat(hers.calendar.cancel(theirs).refusal()).isEqualTo("booking-not-found");
        VenueCalendar.Booking booking =
                onWhatsApp.calendar.upcoming("+" + ANDREI).getFirst();
        assertThat(hers.calendar
                        .move(booking, booking.startsAt().plusSeconds(3600), 60, null, null, UUID.randomUUID())
                        .refusal())
                .isEqualTo("booking-not-found");
    }
}
