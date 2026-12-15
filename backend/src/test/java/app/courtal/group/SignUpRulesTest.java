package app.courtal.group;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.courtal.api.model.LastWaveDto;
import app.courtal.api.model.SignUpRuleDto;
import app.courtal.api.model.SignUpSettingsDto;
import app.courtal.api.model.SignUpTimeDto;
import app.courtal.common.error.ApiException;
import java.time.Instant;
import java.time.LocalTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** The sign-up settings' defaults and rules, without a database. */
class SignUpRulesTest {

    static SignUpSettingsDto settings(SignUpRuleDto rule, String opens, String closes, String late) {
        return new SignUpSettingsDto(
                rule,
                false,
                time(opens),
                time(closes),
                time(late),
                SignUpSettingsDto.WaveMinutesEnum.NUMBER_60,
                LastWaveDto.NOBODY);
    }

    /** {@code "1 20:00"} is the day before at 20:00. */
    static SignUpTimeDto time(String daysAndTime) {
        String[] parts = daysAndTime.split(" ");
        return new SignUpTimeDto(Integer.parseInt(parts[0]), parts[1]);
    }

    @Test
    void theDefaultsAreTheContracts() {
        SignUpSettingsDto d = SignUpRules.defaults().dto();
        assertThat(d.getRule()).isEqualTo(SignUpRuleDto.FIRST_COME);
        assertThat(d.getLastAfterLateCancel()).isFalse();
        assertThat(d.getSubgroupCount()).isNull();
        assertThat(d.getOpensAt()).isEqualTo(new SignUpTimeDto(2, "18:00"));
        assertThat(d.getClosesAt()).isEqualTo(new SignUpTimeDto(1, "20:00"));
        assertThat(d.getLateAfter()).isEqualTo(new SignUpTimeDto(1, "22:00"));
        assertThat(d.getWaveMinutes()).isEqualTo(SignUpSettingsDto.WaveMinutesEnum.NUMBER_60);
        assertThat(d.getLastWave()).isEqualTo(LastWaveDto.NOBODY);
        assertThat(d.getLastWaveGroupId()).isNull();
        assertThat(SignUpRules.of(d)).isEqualTo(SignUpRules.defaults());
    }

    @Test
    void theTimesMustBeInOrder() {
        assertThat(SignUpRules.of(settings(SignUpRuleDto.FIRST_COME, "2 12:00", "0 12:00", "0 16:00")))
                .isNotNull();
        assertThatThrownBy(() -> SignUpRules.of(settings(SignUpRuleDto.FIRST_COME, "1 20:00", "1 20:00", "1 22:00")))
                .isInstanceOf(ApiException.class)
                .hasMessage("Close sign-up after it opens.");
        assertThatThrownBy(() -> SignUpRules.of(settings(SignUpRuleDto.FIRST_COME, "0 08:00", "1 20:00", "0 22:00")))
                .hasMessage("Close sign-up after it opens.");
        assertThatThrownBy(() -> SignUpRules.of(settings(SignUpRuleDto.FIRST_COME, "2 18:00", "1 20:00", "1 20:00")))
                .hasMessage("Late cancelling starts after sign-up closes.");
        assertThatThrownBy(() -> SignUpRules.of(settings(SignUpRuleDto.FIRST_COME, "3 18:00", "1 20:00", "1 22:00")))
                .hasMessage("Choose the game's day or up to 2 days before.");
        assertThatThrownBy(() -> SignUpRules.of(settings(SignUpRuleDto.FIRST_COME, "2 18:15", "1 20:00", "1 22:00")))
                .hasMessage("Choose a time on the hour or half hour.");
    }

    @Test
    void subgroupsGoWithRotationOnly() {
        SignUpSettingsDto rotation = settings(SignUpRuleDto.ROTATION, "2 18:00", "1 20:00", "1 22:00");
        assertThatThrownBy(() -> SignUpRules.of(rotation)).hasMessage("Choose how many subgroups take turns.");
        rotation.setSubgroupCount(4);
        assertThat(SignUpRules.of(rotation).subgroupCount()).isEqualTo(4);
        assertThat(SignUpRules.of(rotation).rotation()).isTrue();

        SignUpSettingsDto firstCome = settings(SignUpRuleDto.FIRST_COME, "2 18:00", "1 20:00", "1 22:00");
        firstCome.setSubgroupCount(2);
        assertThatThrownBy(() -> SignUpRules.of(firstCome)).hasMessage("Subgroups are only for taking turns.");

        assertThat(Groups.subgroups(2)).containsExactly("a", "b");
        assertThat(Groups.subgroups(4)).containsExactly("a", "b", "c", "d");
    }

    @Test
    void anotherGroupGoesWithTheOtherGroupWaveOnly() {
        SignUpSettingsDto other = settings(SignUpRuleDto.FIRST_COME, "2 18:00", "1 20:00", "1 22:00");
        other.setLastWave(LastWaveDto.OTHER_GROUP);
        assertThatThrownBy(() -> SignUpRules.of(other)).hasMessage("Choose one of your other groups.");
        UUID group = UUID.randomUUID();
        other.setLastWaveGroupId(group);
        assertThat(SignUpRules.of(other).lastWaveGroupId()).isEqualTo(group);

        other.setLastWave(LastWaveDto.EVERYONE);
        assertThatThrownBy(() -> SignUpRules.of(other))
                .hasMessage("Choose a group only when the last wave is another group.");
    }

    @Test
    void cancellingBecomesLateBeforeTheStart() {
        SignUpRules.Time dayBefore = new SignUpRules.Time(1, LocalTime.of(23, 30));
        assertThat(SignUpRules.lateBeforeStart(dayBefore, LocalTime.of(6, 0))).isTrue();
        SignUpRules.Time sameDay = new SignUpRules.Time(0, LocalTime.of(19, 0));
        assertThat(SignUpRules.lateBeforeStart(sameDay, LocalTime.of(19, 30))).isTrue();
        assertThat(SignUpRules.lateBeforeStart(sameDay, LocalTime.of(19, 0))).isFalse();
        assertThat(SignUpRules.lateBeforeStart(sameDay, LocalTime.of(18, 0))).isFalse();
    }

    @Test
    void cancellingIsLateFromTheLocalTimeBeforeTheGamesDayInCluj() {
        SignUpRules.Time dayBefore = new SignUpRules.Time(1, LocalTime.of(22, 0));
        assertThat(SignUpRules.lateFrom(dayBefore, Instant.parse("2026-12-17T17:30:00Z")))
                .as("19:30 in Cluj in winter")
                .isEqualTo(Instant.parse("2026-12-16T20:00:00Z"));
        assertThat(SignUpRules.lateFrom(dayBefore, Instant.parse("2026-12-17T22:30:00Z")))
                .as("00:30 on the 18th in Cluj: the day before is the 17th")
                .isEqualTo(Instant.parse("2026-12-17T20:00:00Z"));
        assertThat(SignUpRules.lateFrom(
                        new SignUpRules.Time(2, LocalTime.of(18, 0)), Instant.parse("2026-07-02T16:00:00Z")))
                .as("summer time")
                .isEqualTo(Instant.parse("2026-06-30T15:00:00Z"));
        assertThat(SignUpRules.lateFrom(
                        new SignUpRules.Time(2, LocalTime.of(20, 0)), Instant.parse("2026-10-26T17:00:00Z")))
                .as("across the October clock change")
                .isEqualTo(Instant.parse("2026-10-24T17:00:00Z"));
        assertThat(SignUpRules.lateFrom(
                        new SignUpRules.Time(0, LocalTime.of(17, 0)), Instant.parse("2026-12-17T17:30:00Z")))
                .as("on the game's day")
                .isEqualTo(Instant.parse("2026-12-17T15:00:00Z"));
    }
}
