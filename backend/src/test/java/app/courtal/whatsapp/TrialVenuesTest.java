package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import app.courtal.management.CalendarStore;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.ApplicationRunner;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** The team can try booking at every venue of Courtal's list, and nobody else can (COURTAL-375). */
class TrialVenuesTest extends GameTestSupport {

    private static final String TEAM = "trial-team";

    @DynamicPropertySource
    static void theTeam(DynamicPropertyRegistry r) {
        r.add("courtal.team.emails", () -> TEAM + "@example.com");
        r.add("courtal.management.trial-venues", () -> "true");
    }

    @Autowired
    InAppCalendar calendar;

    @Autowired
    CalendarStore store;

    @Autowired
    @Qualifier("trialVenues")
    ApplicationRunner trials;

    @BeforeEach
    void theyAreThere() throws Exception {
        trials.run(null);
    }

    /** The other tests share the database. */
    @AfterEach
    void forget() {
        jdbc.update("DELETE FROM managed_venues WHERE trial_of IS NOT NULL OR slug = 'joined'");
    }

    private UUID trialOf(String listed) {
        return jdbc.queryForObject("SELECT id FROM managed_venues WHERE trial_of = ?", UUID.class, listed);
    }

    private VenueCalendar.Outcome book(VenueCalendar mine, UUID venue) {
        Instant ten = tomorrow.plusDays(1).atTime(10, 0).atZone(Texts.ZONE).toInstant();
        return mine.book(venue, new VenueCalendar.NewBooking("padel", ten, 60, "Proba", null), UUID.randomUUID());
    }

    @Test
    void theTeamBooksAtEveryVenueAndNothingIsListedAsBookedElsewhere() throws Exception {
        Person me = person(TEAM, "ro");
        VenueCalendar mine = calendar.forAccount(me.id());

        assertThat(mine.listed()).isEmpty();
        assertThat(mine.availability(trialOf("casapadel"), tomorrow.plusDays(1), "padel", 60))
                .isNotEmpty();
        assertThat(mine.cityIds()).containsEntry(trialOf("casapadel"), "cluj");
        VenueCalendar.Booking booked = book(mine, trialOf("casapadel")).booking();
        assertThat(booked).isNotNull();
        var list = ok(call(me.token(), "GET", "/api/v1/me/court-bookings?when=upcoming", null))
                .get("items");
        assertThat(list).hasSize(1);
        assertThat(list.get(0).get("venueName").asString()).endsWith("(probă)");
        assertThat(list.get(0).get("venueId").isNull()).isTrue();
        ok(call(me.token(), "POST", "/api/v1/me/court-bookings/" + booked.id() + "/cancel", null));
        assertThat(mine.upcoming(null)).isEmpty();
    }

    @Test
    void nobodyElseCanOrIsToldOfThem() throws Exception {
        VenueCalendar hers = calendar.forAccount(person("ana", "ro").id());
        UUID trial = trialOf("casapadel");

        assertThat(hers.names()).extracting(VenueNames.Name::id).doesNotContain(trial);
        assertThat(hers.searchVenues("padel")).isEmpty();
        assertThat(hers.venue(trial)).isEmpty();
        assertThat(hers.listed()).extracting(VenueCalendar.Listed::id).contains("casapadel");
        assertThat(book(hers, trial).refusal()).isEqualTo("app-bookings-off");
        // Nor on WhatsApp.
        assertThat(calendar.names()).extracting(VenueNames.Name::id).doesNotContain(trial);
    }

    @Test
    void aTrialEndsWhenTheVenueJoinsAndNoSecondOneIsMade() throws Exception {
        VenueCalendar mine = calendar.forAccount(person(TEAM, "ro").id());
        UUID trial = trialOf("casapadel");
        int before = jdbc.queryForObject("SELECT count(*) FROM managed_venues", Integer.class);
        trials.run(null);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM managed_venues", Integer.class))
                .isEqualTo(before);

        UUID joined = store.createVenue("joined", "Casa de Padel", "casapadel");
        store.addCourt(joined, "Teren 1", List.of("padel"), null, null, 100);
        store.setOpeningHours(joined, null, Map.of(1, List.of()));
        store.setAppBookings(joined, true);
        assertThat(mine.names())
                .extracting(VenueNames.Name::id)
                .contains(joined)
                .doesNotContain(trial);
    }
}
