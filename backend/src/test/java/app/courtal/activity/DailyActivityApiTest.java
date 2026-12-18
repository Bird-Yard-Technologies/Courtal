package app.courtal.activity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.atLeast;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import app.courtal.common.mail.Email;
import app.courtal.common.mail.EmailSender;
import app.courtal.game.GameTestSupport;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/** Counting signed-in users each day and the team's morning email (COURTAL-256). */
class DailyActivityApiTest extends GameTestSupport {

    @DynamicPropertySource
    static void team(DynamicPropertyRegistry registry) {
        registry.add("courtal.team.emails", () -> "team@courtal.test, other@courtal.test");
    }

    @MockitoBean
    EmailSender mail;

    @Autowired
    DailyActivity job;

    @AfterEach
    void cleanUpTotals() {
        jdbc.update("DELETE FROM daily_activity");
    }

    @Test
    void aSignedInRequestCountsTheUserOnceForTheDay() throws Exception {
        Person ana = person("ana", "en");
        ok(call(ana.token(), "GET", "/api/v1/me", null));
        ok(call(ana.token(), "GET", "/api/v1/me", null));

        assertThat(jdbc.queryForList("SELECT day FROM user_activity_days WHERE user_id = ?", LocalDate.class, ana.id()))
                .containsExactly(today);
    }

    @Test
    void requestsWithoutSigningInCountNobody() throws Exception {
        assertThat(get("/api/v1/version").statusCode()).isEqualTo(200);
        assertThat(get("/api/v1/me").statusCode()).isEqualTo(401);

        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_activity_days", Integer.class))
                .isZero();
    }

    @Test
    void deletingAnAccountDeletesItsDays() throws Exception {
        Person ana = person("ana", "en");
        jdbc.update("DELETE FROM users WHERE id = ?", ana.id());

        assertThat(jdbc.queryForObject("SELECT count(*) FROM user_activity_days", Integer.class))
                .isZero();
    }

    @Test
    void theMorningJobSavesTheTotalsEmailsTheTeamOnceAndForgetsOldDays() throws Exception {
        Person ana = person("ana", "en");
        Person bogdan = person("bogdan", "ro");
        Person cata = person("cata", "en");
        LocalDate yesterday = today.minusDays(1);
        jdbc.update("DELETE FROM user_activity_days");
        active(ana, yesterday);
        active(bogdan, yesterday);
        active(ana, yesterday.minusDays(7));
        active(cata, yesterday.minusDays(3));
        active(cata, today.minusDays(DailyActivity.KEEP_DAYS + 1));
        jdbc.update(
                "UPDATE users SET created_at = (CAST(? AS date) + time '12:00') AT TIME ZONE 'Europe/Bucharest'"
                        + " WHERE id = ?",
                yesterday,
                bogdan.id());
        clearInvocations(mail);

        job.report(today);

        assertThat(jdbc.queryForList(
                        "SELECT active_users || '/' || new_users FROM daily_activity WHERE day = ?",
                        String.class,
                        yesterday))
                .containsExactly("2/1");
        assertThat(jdbc.queryForList(
                        "SELECT active_users FROM daily_activity WHERE day = ?", Integer.class, yesterday.minusDays(7)))
                .containsExactly(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM daily_activity", Integer.class))
                .as("the finished days of the last 30, none older")
                .isEqualTo(DailyActivity.KEEP_DAYS);
        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM user_activity_days WHERE day < ?",
                        Integer.class,
                        today.minusDays(DailyActivity.KEEP_DAYS)))
                .isZero();

        ArgumentCaptor<Email> sent = ArgumentCaptor.forClass(Email.class);
        verify(mail, atLeast(1)).send(sent.capture());
        List<Email> emails = sent.getAllValues();
        assertThat(emails).extracting(Email::to).containsExactlyInAnyOrder("team@courtal.test", "other@courtal.test");
        Email email = emails.getFirst();
        assertThat(email.subject()).endsWith(": 2 active users");
        assertThat(email.text())
                .contains("Active: 2 (1 a week before)")
                .contains("New sign-ups: 1 (0 a week before)")
                .contains("Active in the last 7 days: 3")
                .contains("Active in the last 30 days: 3");
        for (Person p : List.of(ana, bogdan, cata)) {
            assertThat(email.subject() + email.text()).doesNotContain(p.id().toString());
        }
        assertThat(email.text()).doesNotContain("Ana").doesNotContain("example.com");

        clearInvocations(mail);
        job.report(today);
        verify(mail, never()).send(org.mockito.ArgumentMatchers.any());
    }

    private void active(Person who, LocalDate day) {
        jdbc.update("INSERT INTO user_activity_days (day, user_id) VALUES (?, ?)", day, who.id());
    }
}
