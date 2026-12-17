package app.courtal.management;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * The launch reset (COURTAL-252, decision D32), {@code infra/scripts/launch-reset.sql}: every table is on one of its
 * lists, and a trial clears the players' data while an admin keeps the account, the sign-in and the bookings.
 */
class LaunchResetTest extends ManagementTestSupport {

    private static final Path SQL = Path.of("..", "infra", "scripts", "launch-reset.sql");

    @Autowired
    TransactionTemplate transactions;

    record Lists(Set<String> keep, Set<String> trim, Set<String> clear) {}

    static Lists lists() throws Exception {
        String sql = Files.readString(SQL, StandardCharsets.UTF_8);
        Set<String> keep = new HashSet<>();
        Set<String> trim = new HashSet<>();
        Matcher m = Pattern.compile("(?m)^-- (keep|trim): ([a-z_]+)\\s*$").matcher(sql);
        while (m.find()) {
            (m.group(1).equals("keep") ? keep : trim).add(m.group(2));
        }
        Matcher t = Pattern.compile("(?s)TRUNCATE TABLE(.*?);").matcher(sql);
        assertThat(t.find()).isTrue();
        Set<String> clear = new HashSet<>();
        for (String name : t.group(1).split(",")) {
            clear.add(name.strip());
        }
        return new Lists(keep, trim, clear);
    }

    @Test
    void everyTableIsKeptTrimmedOrClearedAndOnlyOnce() throws Exception {
        Lists lists = lists();
        List<String> tables = jdbc.queryForList(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'",
                String.class);
        List<String> missing = new ArrayList<>();
        for (String table : tables) {
            int on = (lists.keep().contains(table) ? 1 : 0)
                    + (lists.trim().contains(table) ? 1 : 0)
                    + (lists.clear().contains(table) ? 1 : 0);
            if (on != 1) {
                missing.add(table + (on == 0 ? " (on no list)" : " (on several lists)"));
            }
        }
        assertThat(missing)
                .as("Add each new table to infra/scripts/launch-reset.sql, as kept, trimmed or cleared")
                .isEmpty();
    }

    @Test
    void aTrialClearsThePlayersAndKeepsTheCalendarAndItsAdmins() throws Exception {
        Admin ana = admin("ana");
        Person andrei = person("andrei", "ro");
        UUID court = store.addCourt(ana.venueId(), "Teren 1", List.of("tennis"), null, null, 100);
        book(ana, court, LocalDate.now(Availability.ZONE).plusDays(2), "19:00", 60, "Ionescu D.");
        call(
                andrei.token(),
                "POST",
                "/api/v1/games",
                singles(LocalDate.now(Availability.ZONE).plusDays(3), "18:00"));
        UUID anaId = jdbc.queryForObject("SELECT id FROM users WHERE email = 'ana@example.com'", UUID.class);
        int bookings = jdbc.queryForObject("SELECT count(*) FROM court_bookings", Integer.class);
        int venues = jdbc.queryForObject("SELECT count(*) FROM managed_venues", Integer.class);
        String sql = Files.readString(SQL, StandardCharsets.UTF_8);

        transactions.executeWithoutResult(status -> {
            jdbc.execute(sql);
            assertThat(jdbc.queryForObject("SELECT count(*) FROM games", Integer.class))
                    .isZero();
            assertThat(jdbc.queryForObject(
                            "SELECT count(*) FROM users WHERE email = 'andrei@example.com'", Integer.class))
                    .isZero();
            assertThat(jdbc.queryForList("SELECT id FROM users", UUID.class)).contains(anaId);
            assertThat(jdbc.queryForObject(
                            "SELECT count(*) FROM user_identities WHERE user_id = ? AND password_hash IS NOT NULL",
                            Integer.class,
                            anaId))
                    .isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT count(*) FROM court_bookings", Integer.class))
                    .isEqualTo(bookings);
            assertThat(jdbc.queryForObject("SELECT count(*) FROM managed_venues", Integer.class))
                    .isEqualTo(venues);
            assertThat(jdbc.queryForObject("SELECT count(*) FROM sports", Integer.class))
                    .isPositive();
            status.setRollbackOnly();
        });
    }
}
