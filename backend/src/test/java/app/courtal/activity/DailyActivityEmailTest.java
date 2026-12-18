package app.courtal.activity;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.common.mail.Email;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

/** The team's daily email (COURTAL-256): counts only, and the copy rules of AGENTS.md section 4. */
class DailyActivityEmailTest {

    private static final LocalDate THURSDAY = LocalDate.of(2026, 12, 17);

    @Test
    void saysTheDaysNumbersAndTheWeekBefore() {
        Email email =
                DailyActivity.email(new DailyActivity.Numbers(THURSDAY, 12, 3, 9, 1, 40, 85), "team@courtal.test");

        assertThat(email.to()).isEqualTo("team@courtal.test");
        assertThat(email.subject()).isEqualTo("Courtal on Thursday 17 December: 12 active users");
        assertThat(email.text())
                .startsWith("Signed-in users on Thursday 17 December 2026.")
                .contains("Active: 12 (9 a week before)")
                .contains("New sign-ups: 3 (1 a week before)")
                .contains("Active in the last 7 days: 40")
                .contains("Active in the last 30 days: 85");
    }

    @Test
    void leavesOutTheWeekBeforeWhenItWasNotCounted() {
        Email email =
                DailyActivity.email(new DailyActivity.Numbers(THURSDAY, 1, 0, null, null, 1, 1), "t@courtal.test");

        assertThat(email.subject()).endsWith(": 1 active user");
        assertThat(email.text())
                .contains("Active: 1\n")
                .contains("New sign-ups: 0\n")
                .doesNotContain("a week before");
    }

    @Test
    void followsTheCopyRules() {
        Email email =
                DailyActivity.email(new DailyActivity.Numbers(THURSDAY, 12, 3, 9, 1, 40, 85), "team@courtal.test");

        assertThat(email.subject() + email.text()).doesNotContain("\u00b7", "\u2014", "\u2013", "!");
    }
}
