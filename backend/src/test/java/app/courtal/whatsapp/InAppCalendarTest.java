package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import app.courtal.ai.FakeBudget;
import app.courtal.management.Availability;
import app.courtal.management.Availability.Interval;
import app.courtal.management.CalendarStore;
import app.courtal.management.CourtMembers;
import app.courtal.management.CourtPrices;
import app.courtal.whatsapp.VenueCalendar.NewBooking;
import app.courtal.whatsapp.VenueCalendar.Outcome;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.json.JsonMapper;

/**
 * The bot's calendar is the venue calendar (COURTAL-243, decision D31): every question the bot asks, every reason it
 * can be told no, two players at the same instant, an admin's booking, and the bot's whole conversation.
 */
class InAppCalendarTest extends IntegrationTest {

    @Autowired
    InAppCalendar calendar;

    @Autowired
    CalendarStore store;

    @Autowired
    CourtPrices prices;

    @Autowired
    CourtMembers members;

    @Autowired
    JdbcTemplate jdbc;

    private UUID venue;
    private UUID court;
    private String slug;
    private final LocalDate day = LocalDate.now(Availability.ZONE).plusDays(2);

    private Instant at(String time) {
        return day.atTime(LocalTime.parse(time)).atZone(Availability.ZONE).toInstant();
    }

    private NewBooking tennis(String time, int minutes, String phone) {
        return new NewBooking("tennis", at(time), minutes, "Andrei", phone);
    }

    @BeforeEach
    void venue() {
        slug = "v-" + UUID.randomUUID().toString().substring(0, 8);
        venue = store.createVenue(slug, "Baza Vânătorul", null);
        court = store.addCourt(venue, "Teren 1", List.of("tennis"), "clay", false, 100);
        Map<Integer, List<Interval>> hours = new HashMap<>();
        for (int d = 1; d <= 7; d++) {
            hours.put(d, List.of(new Interval(8 * 60, 22 * 60)));
        }
        store.setOpeningHours(venue, null, hours);
        store.setWhatsApp(venue, true);
    }

    @Test
    void onlyVenuesWithWhatsAppOnExistForTheBot() {
        assertThat(calendar.venueBySlug(slug)).isPresent();
        assertThat(calendar.searchVenues("vanatorul"))
                .extracting(VenueCalendar.Venue::id)
                .contains(venue);
        store.setWhatsApp(venue, false);
        assertThat(calendar.venueBySlug(slug)).isEmpty();
        assertThat(calendar.venue(venue)).isEmpty();
        assertThat(calendar.availability(venue, day, "tennis", 60)).isEmpty();
        assertThat(calendar.book(venue, tennis("19:00", 60, "+40700000001"), UUID.randomUUID())
                        .refusal())
                .isEqualTo("whatsapp-off");
    }

    @Test
    void whatAPlayerMayAskAboutTheVenueComesFromTheCalendar() {
        int weekday = day.getDayOfWeek().getValue();
        prices.replace(
                venue,
                List.of(
                        new CourtPrices.Rule(
                                false, List.of(), List.of(weekday), 16 * 60, 22 * 60, null, null, 150, 130),
                        new CourtPrices.Rule(
                                true, List.of(), List.of(weekday), 20 * 60, 22 * 60, null, null, 10, null)));
        store.addClosedDay(venue, null, day.plusDays(1), "Turneu");
        store.setAbout(venue, "Parcare gratuită.");

        VenueCalendar.Info info = calendar.info(venue, day);

        assertThat(info.address()).as("not in Courtal's list").isNull();
        assertThat(info.about()).isEqualTo("Parcare gratuită.");
        VenueCalendar.CourtInfo one = info.courts().getFirst();
        assertThat(one.indoor()).isFalse();
        assertThat(one.days()).hasSize(7);
        assertThat(one.days().get(0)).isEqualTo(new VenueCalendar.DayInfo(day, List.of("08:00-22:00"), null));
        assertThat(one.days().get(1)).isEqualTo(new VenueCalendar.DayInfo(day.plusDays(1), List.of(), "Turneu"));
        assertThat(one.prices())
                .containsExactly(
                        new VenueCalendar.PriceInfo("08:00-16:00", 100, 100),
                        new VenueCalendar.PriceInfo("16:00-20:00", 150, 130),
                        new VenueCalendar.PriceInfo("20:00-22:00", 160, 140));
    }

    @Test
    void aBookingAppearsInTheCalendarAtTheCourtsPriceNotPaid() {
        Outcome o = calendar.book(venue, tennis("19:00", 90, "+40700000001"), UUID.randomUUID());
        assertThat(o.refusal()).isNull();
        CalendarStore.Booking saved = store.booking(o.booking().id()).orElseThrow();
        assertThat(saved.source()).isEqualTo("whatsapp");
        assertThat(saved.priceRon()).isEqualTo(150);
        assertThat(saved.paid()).isFalse();
        assertThat(saved.customerPhone()).isEqualTo("+40700000001");
        assertThat(calendar.upcoming("+40700000001"))
                .extracting(VenueCalendar.Booking::id)
                .contains(saved.id());
    }

    @Test
    void everyReasonWhyNot() {
        UUID key = UUID.randomUUID();
        assertThat(calendar.book(venue, new NewBooking("padel", at("19:00"), 60, "A", "+40700000001"), key)
                        .refusal())
                .isEqualTo("sport-not-offered");
        assertThat(calendar.book(venue, tennis("19:00", 45, "+40700000001"), key)
                        .refusal())
                .isEqualTo("length-not-offered");
        assertThat(calendar.book(venue, tennis("19:10", 60, "+40700000001"), key)
                        .refusal())
                .isEqualTo("not-on-the-grid");
        assertThat(calendar.book(
                                venue,
                                new NewBooking("tennis", Instant.now().plusSeconds(600), 60, "A", "+40700000001"),
                                key)
                        .refusal())
                .isIn("too-soon", "not-on-the-grid");
        assertThat(calendar.book(
                                venue,
                                new NewBooking(
                                        "tennis",
                                        LocalDate.now(Availability.ZONE)
                                                .plusDays(30)
                                                .atTime(19, 0)
                                                .atZone(Availability.ZONE)
                                                .toInstant(),
                                        60,
                                        "A",
                                        "+40700000001"),
                                key)
                        .refusal())
                .isEqualTo("too-far-ahead");
        assertThat(calendar.book(venue, tennis("22:00", 60, "+40700000001"), key)
                        .refusal())
                .isEqualTo("closed");

        Outcome made = calendar.book(venue, tennis("19:00", 60, "+40700000001"), key);
        assertThat(made.refusal()).isNull();
        // The same request again: the same booking. Another request with the same key: refused.
        assertThat(calendar.book(venue, tennis("19:00", 60, "+40700000001"), key)
                        .booking()
                        .id())
                .isEqualTo(made.booking().id());
        assertThat(calendar.book(venue, tennis("20:00", 60, "+40700000001"), key)
                        .refusal())
                .isEqualTo("idempotency-key-reused");
        assertThat(calendar.book(venue, tennis("19:00", 60, "+40700000002"), UUID.randomUUID())
                        .refusal())
                .isEqualTo("slot-taken");
    }

    /** One number cannot fill a venue; what the venue books for a player does not count (COURTAL-347). */
    @Test
    void aNumberHasAtMostTenComingBookingsAtAVenue() {
        String phone = "+40700000003";
        Outcome first = calendar.book(venue, tennis("08:00", 60, phone), UUID.randomUUID());
        for (int hour = 9; hour < 18; hour++) {
            assertThat(calendar.book(venue, tennis("%02d:00".formatted(hour), 60, phone), UUID.randomUUID())
                            .refusal())
                    .isNull();
        }
        assertThat(calendar.book(venue, tennis("18:00", 60, phone), UUID.randomUUID())
                        .refusal())
                .isEqualTo("too-many-bookings");
        assertThat(calendar.book(venue, tennis("19:00", 60, "+40700000004"), UUID.randomUUID())
                        .refusal())
                .isNull();

        jdbc.update(
                "UPDATE court_bookings SET source = 'manual' WHERE id = ?",
                first.booking().id());
        assertThat(calendar.book(venue, tennis("18:00", 60, phone), UUID.randomUUID())
                        .refusal())
                .isNull();
    }

    @Test
    void twoPlayersBookingTheLastCourtAtTheSameInstant_oneGetsIt() throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        List<Callable<String>> both = List.of(
                () -> String.valueOf(calendar.book(venue, tennis("18:00", 60, "+40700000001"), UUID.randomUUID())
                        .refusal()),
                () -> String.valueOf(calendar.book(venue, tennis("18:00", 60, "+40700000002"), UUID.randomUUID())
                        .refusal()));
        List<String> results = new ArrayList<>();
        for (Future<String> f : pool.invokeAll(both)) {
            results.add(f.get());
        }
        pool.shutdown();
        assertThat(results).containsExactlyInAnyOrder("null", "slot-taken");
    }

    @Test
    void aTimeBookedOrBlockedByAnAdminIsGoneFromTheNextAnswer() {
        assertThat(starts()).contains("19:00", "10:00");
        store.book(new CalendarStore.NewBooking(
                venue, court, "tennis", at("19:00"), 60, "manual", "Ionescu D.", null, 100, false, null));
        store.block(venue, court, at("10:00"), 60, "rain");
        assertThat(starts()).doesNotContain("19:00", "18:30", "10:00", "09:30");
        // A booking without a phone is never given to the bot.
        assertThat(calendar.upcoming("+40700000001")).noneMatch(b -> b.venueId().equals(venue));
    }

    private List<String> starts() {
        return calendar.availability(venue, day, "tennis", 60).stream()
                .map(s -> s.startsAt().atZone(Availability.ZONE).toLocalTime().toString())
                .toList();
    }

    @Test
    void aMemberIsKnownByTheirNumberAndPaysTheirPrice() {
        prices.replace(
                venue,
                List.of(new CourtPrices.Rule(
                        false, List.of(), List.of(1, 2, 3, 4, 5, 6, 7), 0, 1440, null, null, 150, 130)));
        members.add(venue, "Andrei", "+40700000001", day, day);
        Outcome member = calendar.book(venue, tennis("19:00", 60, "+40700000001"), UUID.randomUUID());
        assertThat(store.booking(member.booking().id()).orElseThrow().priceRon())
                .isEqualTo(130);
        Outcome other = calendar.book(venue, tennis("20:00", 60, "+40700000002"), UUID.randomUUID());
        assertThat(store.booking(other.booking().id()).orElseThrow().priceRon()).isEqualTo(150);

        // Valid today but over by then: the full price, and why. Closed days and starts off the grid are known.
        members.add(venue, "Dan", "+40700000003", LocalDate.now(Availability.ZONE), day.minusDays(1));
        VenueCalendar.Slot free =
                calendar.availability(venue, day, "tennis", 60).getFirst();
        assertThat(calendar.quote(venue, free, 60, "+40700000003"))
                .isEqualTo(new VenueCalendar.Quote("Teren 1", 150, null, day.minusDays(1)));
        members.add(venue, "Ion", "+40700000004", day.plusDays(1), day.plusDays(30));
        assertThat(calendar.quote(venue, free, 60, "+40700000004"))
                .isEqualTo(new VenueCalendar.Quote("Teren 1", 150, null, null, day.plusDays(1)));
        LocalDate today = LocalDate.now(Availability.ZONE);
        members.add(venue, "Ana", "+40700000005", today.minusDays(40), today.minusDays(10));
        assertThat(calendar.quote(venue, free, 60, "+40700000005"))
                .isEqualTo(new VenueCalendar.Quote("Teren 1", 150, null, today.minusDays(10)));
        members.add(venue, "Dana", "+40700000006", today.minusYears(1), today.minusMonths(6));
        assertThat(calendar.quote(venue, free, 60, "+40700000006"))
                .as("long ago")
                .isEqualTo(new VenueCalendar.Quote("Teren 1", 150, null));
        assertThat(calendar.open(venue, "tennis", day)).isTrue();
        assertThat(calendar.open(venue, "padel", day)).isFalse();
        assertThat(calendar.canStart(venue, "tennis", 60, at("19:00")))
                .as("taken")
                .isTrue();
        assertThat(calendar.canStart(venue, "tennis", 60, at("19:10"))).isFalse();
        store.addClosedDay(venue, null, day.plusDays(1), null);
        assertThat(calendar.open(venue, "tennis", day.plusDays(1))).isFalse();

        // The player hears the same price before booking, and another one is refused.
        VenueCalendar.Slot slot =
                calendar.availability(venue, day, "tennis", 60).getFirst();
        VenueCalendar.Quote quote = calendar.quote(venue, slot, 60, "+40700000001");
        assertThat(quote.priceRon()).isEqualTo(130);
        assertThat(quote.memberUntil()).isEqualTo(day);
        assertThat(calendar.quote(venue, slot, 60, "+40700000002"))
                .isEqualTo(new VenueCalendar.Quote(quote.courtName(), 150, null));
        VenueCalendar.NewBooking asked =
                new VenueCalendar.NewBooking("tennis", slot.startsAt(), 60, "Andrei", "+40700000001", 150);
        assertThat(calendar.book(venue, asked, UUID.randomUUID()).refusal()).isEqualTo("price-changed");
    }

    @Test
    void cancellingFollowsTheVenuesRule() {
        Outcome made = calendar.book(venue, tennis("19:00", 60, "+40700000001"), UUID.randomUUID());
        assertThat(calendar.cancel(made.booking().id()).booking().status()).isEqualTo("cancelled");
        assertThat(calendar.cancel(made.booking().id()).booking().status()).isEqualTo("cancelled");

        // Starting in 3 hours, within the 4 hours for cancelling.
        Instant soon = Instant.now().plusSeconds(3 * 3600);
        CalendarStore.Booking close = store.book(new CalendarStore.NewBooking(
                venue, court, "tennis", soon, 60, "whatsapp", "Andrei", "+40700000001", 100, false, null));
        assertThat(calendar.cancel(close.id()).refusal()).isEqualTo("too-late-to-cancel");
        CalendarStore.Booking past = store.book(new CalendarStore.NewBooking(
                venue,
                court,
                "tennis",
                Instant.now().minusSeconds(7200),
                60,
                "whatsapp",
                "A",
                "+40700000001",
                100,
                false,
                null));
        assertThat(calendar.cancel(past.id()).refusal()).isEqualTo("booking-past");
    }

    /** COURTAL-370. */
    @Test
    void aBookingStaysWithThePlayerWhenTheVenueTurnsWhatsAppOff() {
        String phone = "40700000078";
        UUID id = calendar.book(venue, tennis("19:00", 60, "+" + phone), UUID.randomUUID())
                .booking()
                .id();
        store.setWhatsApp(venue, false);
        BotTest.RecordingSender sender = new BotTest.RecordingSender();
        Bot bot = bot(sender);
        java.util.function.BiConsumer<String, String> send = (text, choice) ->
                bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), phone, "Andrei", text, choice));

        send.accept("rezervările mele", null);
        assertThat(sender.last().body())
                .startsWith("Rezervările tale:\nTeren 1,")
                .contains("Baza Vânătorul");
        send.accept("", "c:" + id);
        assertThat(sender.last().body()).startsWith("Anulez rezervarea: Teren 1,");
        send.accept(
                "",
                "cy:" + id + "/" + store.booking(id).orElseThrow().startsAt().getEpochSecond());
        assertThat(sender.last().body()).startsWith("Am anulat: Teren 1,");

        // Its link says so once the venue is in Courtal's list; before that, nothing tells it is a customer.
        send.accept("Rezervare " + slug, null);
        assertThat(sender.last().body()).doesNotContain("Vânătorul");
        jdbc.update("UPDATE managed_venues SET courtal_venue_id = 'clujana' WHERE id = ?", venue);
        try {
            send.accept("Rezervare " + slug, null);
            assertThat(sender.last().body())
                    .startsWith("Baza Vânătorul nu primește acum rezervări pe WhatsApp. Sună la Baza Vânătorul");
        } finally {
            jdbc.update("UPDATE managed_venues SET courtal_venue_id = NULL WHERE id = ?", venue);
        }
    }

    @Test
    void theBotsWholeConversationBooksIntoTheCalendar() {
        BotTest.RecordingSender sender = new BotTest.RecordingSender();
        Bot bot = bot(sender);
        String phone = "40700000077";
        java.util.function.BiConsumer<String, String> tap = (choice, title) -> bot.handle(
                new IncomingMessage("wamid." + UUID.randomUUID(), phone, "Andrei", title, sender.newest(choice)));

        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), phone, "Andrei", "Rezervare " + slug, null));
        // One sport: straight to the days.
        assertThat(sender.last().choices()).contains("d:" + day);
        tap.accept("d:" + day, "Ziua");
        tap.accept("l:60", "60 min");
        // The bot lists nine times a page, from the venue's opening; 09:00 is on the first one.
        String nine = "t:" + at("09:00").getEpochSecond();
        assertThat(sender.last().choices()).contains(nine);
        tap.accept(nine, "09:00-10:00");
        tap.accept("n:profile", "Andrei");
        tap.accept("ok", "Rezervă");

        assertThat(sender.last().body()).startsWith("Gata, ai rezervat: Teren 1");
        List<VenueCalendar.Booking> mine = calendar.upcoming("+" + phone);
        assertThat(mine).hasSize(1);
        assertThat(store.booking(mine.getFirst().id()).orElseThrow().venueId()).isEqualTo(venue);
    }

    /** COURTAL-389. */
    @Test
    void aBookingCanMoveIntoItsOwnTime() {
        Outcome made = calendar.book(venue, tennis("19:00", 60, "+40700000001"), UUID.randomUUID());
        List<Instant> starts = calendar.timesToMoveTo(made.booking(), day).stream()
                .map(VenueCalendar.Slot::startsAt)
                .toList();
        assertThat(starts).contains(at("19:30"), at("18:30")).doesNotContain(at("19:00"));
        assertThat(calendar.movePrice(made.booking(), at("19:30"), 60).refusal())
                .isNull();
    }

    /** "Tenis" is a sport, not Clubul de Tenis: every venue with tennis is offered (COURTAL-348). */
    @Test
    void aSportAsTheVenuesNameListsTheVenuesThatHaveIt() {
        UUID other = store.createVenue("v-" + UUID.randomUUID().toString().substring(0, 8), "Clubul de Tenis", null);
        store.addCourt(other, "Teren 1", List.of("tennis"), "clay", false, 100);
        store.setWhatsApp(other, true);
        BotTest.RecordingSender sender = new BotTest.RecordingSender();
        Bot bot = bot(sender);
        for (String said : List.of("Salut", "tenis")) {
            bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), "40700000078", "Andrei", said, null));
        }
        assertThat(sender.last().body()).isEqualTo("Care bază?");
        assertThat(sender.last().choices()).hasSizeGreaterThan(1).allMatch(c -> c.startsWith("v:"));
    }

    private Bot bot(BotTest.RecordingSender sender) {
        return new Bot(
                new BotTest.MemoryChats(),
                calendar,
                sender,
                new BotTest.SportNames(),
                java.time.Clock.systemUTC(),
                new Assistant(
                        AssistantConfig.OFF,
                        calendar,
                        new BotTest.SportNames(),
                        java.time.Clock.systemUTC(),
                        JsonMapper.builder().build(),
                        new FakeBudget(),
                        null),
                BotTest.NO_VOICE,
                new FakeBudget(),
                null);
    }

    @Test
    void aVenueWithSeveralSportsHasThemAll() {
        VenueCalendar.Venue demo = calendar.venueBySlug("demo").orElseThrow();
        assertThat(demo.name()).isEqualTo("Baza demo Courtal");
        assertThat(demo.sportIds()).containsExactly("tennis", "padel", "football");
    }
}
