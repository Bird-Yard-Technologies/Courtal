package app.courtal.management;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.management.CalendarStore.Court;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/** Enjoy in the calendar (COURTAL-268): three courts in winter, five in summer, open to players, the club's prices. */
class EnjoyVenueTest extends ManagementTestSupport {

    @Autowired
    CourtPrices prices;

    @Autowired
    JdbcTemplate jdbc;

    @AfterEach
    void leaveNothing() {
        jdbc.update("DELETE FROM managed_venues WHERE id = ?", EnjoyVenue.ID);
    }

    private int free(LocalDate today, LocalDate day) {
        CalendarStore.Venue v = store.venue(EnjoyVenue.ID).orElseThrow();
        return store.free(
                        v,
                        day,
                        "tennis",
                        60,
                        today.atStartOfDay(Availability.ZONE).toInstant())
                .getFirst()
                .courtIds()
                .size();
    }

    private int price(Court court, LocalDate day, String time, boolean member) {
        return prices.price(
                court,
                day.atTime(LocalTime.parse(time)).atZone(Availability.ZONE).toInstant(),
                60,
                member);
    }

    @Test
    void enjoyIsAddedOnceAndOpenToPlayers() {
        LocalDate december = LocalDate.of(2026, 12, 27);
        Clock clock =
                Clock.fixed(december.atTime(12, 0).atZone(Availability.ZONE).toInstant(), Availability.ZONE);
        EnjoyVenue enjoy = new EnjoyVenue(store, prices, jdbc, clock, true);
        enjoy.run(null);
        enjoy.run(null);

        CalendarStore.Venue v = store.venueBySlug("enjoy").orElseThrow();
        assertThat(v.courtalVenueId()).isEqualTo("enjoy");
        assertThat(v.whatsappEnabled()).isTrue();
        assertThat(v.appBookingsEnabled()).isTrue();
        assertThat(v.lengthsMinutes()).containsExactly(60, 90, 120);
        List<Court> courts = store.courts(v.id(), true);
        assertThat(courts).hasSize(5);
        assertThat(free(december, december.plusDays(1))).isEqualTo(3);
        assertThat(free(december, LocalDate.of(2027, 4, 30))).isEqualTo(3);
        assertThat(free(december, LocalDate.of(2027, 5, 1))).isEqualTo(5);

        Court one = courts.getFirst();
        assertThat(price(one, december.plusDays(1), "18:00", false)).isEqualTo(150);
        assertThat(price(one, december.plusDays(1), "18:00", true)).isEqualTo(130);
        LocalDate tuesday = LocalDate.of(2027, 6, 8);
        assertThat(price(one, tuesday, "10:00", false)).isEqualTo(60);
        assertThat(price(one, tuesday, "18:00", false)).isEqualTo(70);
        assertThat(price(one, tuesday, "18:00", true)).isEqualTo(60);
        assertThat(price(one, LocalDate.of(2027, 10, 5), "19:00", false)).isEqualTo(80);
        assertThat(price(one, LocalDate.of(2027, 11, 1), "19:00", false)).isEqualTo(150);
    }
}
