package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import app.courtal.management.DemoVenue;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** The team can try booking a court in the app at the demo venue, and nobody else can (COURTAL-338). */
class DemoVenueForTheTeamTest extends GameTestSupport {

    private static final String TEAM = "demo-team";

    @DynamicPropertySource
    static void theTeam(DynamicPropertyRegistry r) {
        r.add("courtal.team.emails", () -> TEAM + "@example.com");
    }

    @Autowired
    InAppCalendar calendar;

    private final LocalDate day = tomorrow.plusDays(1);

    private VenueCalendar.Outcome book(VenueCalendar mine) {
        VenueCalendar.Slot slot =
                calendar.availability(DemoVenue.ID, day, "tennis", 60).getLast();
        return mine.book(
                DemoVenue.ID,
                new VenueCalendar.NewBooking("tennis", slot.startsAt(), 60, "Demo", null),
                UUID.randomUUID());
    }

    @Test
    void theTeamBooksMovesAndCancelsThere() throws Exception {
        Person me = person(TEAM, "ro");
        VenueCalendar mine = calendar.forAccount(me.id());

        assertThat(mine.venueBySlug("demo")).isPresent();
        assertThat(mine.searchVenues("demo"))
                .extracting(VenueCalendar.Venue::id)
                .containsExactly(DemoVenue.ID);
        VenueCalendar.Booking booked = book(mine).booking();
        assertThat(booked).isNotNull();

        var list = ok(call(me.token(), "GET", "/api/v1/me/court-bookings?when=upcoming", null))
                .get("items");
        assertThat(list).hasSize(1);
        assertThat(list.get(0).get("venueName").asString()).isEqualTo("Baza demo Courtal");
        assertThat(list.get(0).get("venueId").isNull()).isTrue();

        VenueCalendar.Slot other =
                mine.availability(DemoVenue.ID, day, "tennis", 60).getFirst();
        assertThat(mine.movePrice(booked, other.startsAt(), 60).refusal()).isNull();
        ok(call(me.token(), "POST", "/api/v1/me/court-bookings/" + booked.id() + "/cancel", null));
        assertThat(mine.upcoming(null)).isEmpty();
    }

    @Test
    void nobodyElseCanOrFindsItInTheApp() throws Exception {
        Person ana = person("ana", "ro");
        VenueCalendar hers = calendar.forAccount(ana.id());

        assertThat(hers.venueBySlug("demo")).isEmpty();
        assertThat(hers.searchVenues("demo")).isEmpty();
        assertThat(hers.availability(DemoVenue.ID, day, "tennis", 60)).isEmpty();
        assertThat(book(hers).refusal()).isEqualTo("app-bookings-off");
    }
}
