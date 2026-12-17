package app.courtal.management;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameTestSupport;
import app.courtal.management.Availability.Interval;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/** Venues with an admin each, made through the team's own call, for the calendar's API tests (COURTAL-236 on). */
abstract class ManagementTestSupport extends GameTestSupport {

    @Autowired
    protected CalendarStore store;

    @DynamicPropertySource
    static void team(DynamicPropertyRegistry registry) {
        registry.add("courtal.team.emails", () -> "tudor@example.com");
    }

    /** A venue and its signed-in admin. */
    protected record Admin(String token, UUID venueId) {}

    private Person team;

    protected Person team() throws Exception {
        if (team == null) {
            team = person("tudor", "ro");
        }
        return team;
    }

    /** Signs up {@code name@example.com} and has the team make them the admin of a new venue open 08:00 to 22:00. */
    protected Admin admin(String name) throws Exception {
        Person p = person(name, "ro");
        ObjectNode in = json.createObjectNode()
                .put("name", "Baza " + name)
                .put("slug", "b-" + UUID.randomUUID().toString().substring(0, 8));
        in.putObject("admin").put("firstName", name).put("email", name + "@example.com");
        HttpResponse<String> r = call(team().token(), "POST", "/api/v1/management/venues", in);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        UUID venue = UUID.fromString(json.readTree(r.body()).path("id").asString());
        Map<Integer, List<Interval>> hours = new HashMap<>();
        for (int d = 1; d <= 7; d++) {
            hours.put(d, List.of(new Interval(8 * 60, 22 * 60)));
        }
        store.setOpeningHours(venue, null, hours);
        return new Admin(p.token(), venue);
    }

    protected static String at(LocalDate day, String time) {
        return day.atTime(LocalTime.parse(time))
                .atZone(Availability.ZONE)
                .toOffsetDateTime()
                .toString();
    }

    protected JsonNode book(Admin a, UUID court, LocalDate day, String time, int minutes, String name)
            throws Exception {
        ObjectNode in = json.createObjectNode()
                .put("customerName", name)
                .put("courtId", court.toString())
                .put("startsAt", at(day, time))
                .put("lengthMinutes", minutes);
        HttpResponse<String> r = call(a.token(), "POST", "/api/v1/management/bookings", in);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return json.readTree(r.body());
    }
}
