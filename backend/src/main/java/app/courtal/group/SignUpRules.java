package app.courtal.group;

import app.courtal.api.model.LastWaveDto;
import app.courtal.api.model.SignUpRuleDto;
import app.courtal.api.model.SignUpSettingsDto;
import app.courtal.api.model.SignUpTimeDto;
import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import app.courtal.game.GameService;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.UUID;

/**
 * A group's sign-up settings (F2 to F4): the contract's defaults and the rules for the times. They are stored and
 * returned with the group here; applying them to games is COURTAL-156 and 157.
 */
final class SignUpRules {

    static final int MAX_DAYS_BEFORE = 2;
    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");

    private SignUpRules() {}

    /** A moment before each game: {@code daysBefore} days before the game's day, at a local time in Cluj. */
    record Time(int daysBefore, LocalTime time) {

        /** Minutes from midnight of the game's day: the earlier the moment, the smaller. */
        int minutes() {
            return -daysBefore * 24 * 60 + time.getHour() * 60 + time.getMinute();
        }

        SignUpTimeDto dto() {
            return new SignUpTimeDto(daysBefore, time.format(HH_MM));
        }
    }

    record Settings(
            String rule,
            boolean lastAfterLateCancel,
            Integer subgroupCount,
            Time opensAt,
            Time closesAt,
            Time lateAfter,
            int waveMinutes,
            String lastWave,
            UUID lastWaveGroupId,
            Integer minPlayers) {

        boolean rotation() {
            return "rotation".equals(rule);
        }

        SignUpSettingsDto dto() {
            SignUpSettingsDto dto = new SignUpSettingsDto(
                    SignUpRuleDto.fromValue(rule),
                    lastAfterLateCancel,
                    opensAt.dto(),
                    closesAt.dto(),
                    lateAfter.dto(),
                    SignUpSettingsDto.WaveMinutesEnum.fromValue(waveMinutes),
                    LastWaveDto.fromValue(lastWave));
            dto.setSubgroupCount(subgroupCount);
            dto.setLastWaveGroupId(lastWaveGroupId);
            dto.setMinPlayers(minPlayers);
            return dto;
        }
    }

    /**
     * The defaults of {@code createGroup}: first come, sign-up opens 2 days before at 18:00, closes the day before at
     * 20:00, cancelling is late after the day before at 22:00, waves of 60 minutes and no last wave.
     */
    static Settings defaults() {
        return new Settings(
                "first_come",
                false,
                null,
                new Time(2, LocalTime.of(18, 0)),
                new Time(1, LocalTime.of(20, 0)),
                new Time(1, LocalTime.of(22, 0)),
                60,
                "nobody",
                null,
                null);
    }

    /**
     * Reads and checks the settings a client sent. Whether {@code lastWaveGroupId} is another group of the same
     * organiser and sport is checked by the service, which can see the groups.
     */
    static Settings of(SignUpSettingsDto in) {
        if (in.getRule() == null) {
            throw field("rule", "Choose who gets the spots.");
        }
        String rule = in.getRule().getValue();
        Integer subgroups = in.getSubgroupCount();
        if ("rotation".equals(rule)) {
            if (subgroups == null) {
                throw field("subgroupCount", "Choose how many subgroups take turns.");
            }
            if (subgroups < 2 || subgroups > 4) {
                throw field("subgroupCount", "Choose 2 to 4 subgroups.");
            }
        } else if (subgroups != null) {
            throw field("subgroupCount", "Subgroups are only for taking turns.");
        }

        Time opens = time("opensAt", in.getOpensAt());
        Time closes = time("closesAt", in.getClosesAt());
        Time late = time("lateAfter", in.getLateAfter());
        if (closes.minutes() <= opens.minutes()) {
            throw field("closesAt", "Close sign-up after it opens.");
        }
        if (late.minutes() <= closes.minutes()) {
            throw field("lateAfter", "Late cancelling starts after sign-up closes.");
        }

        if (in.getWaveMinutes() == null) {
            throw field("waveMinutes", "Choose how long each wave waits.");
        }
        if (in.getLastWave() == null) {
            throw field("lastWave", "Choose who gets a spot nobody took.");
        }
        String lastWave = in.getLastWave().getValue();
        UUID otherGroup = in.getLastWaveGroupId();
        if ("other_group".equals(lastWave) && otherGroup == null) {
            throw field("lastWaveGroupId", "Choose one of your other groups.");
        }
        if (!"other_group".equals(lastWave) && otherGroup != null) {
            throw field("lastWaveGroupId", "Choose a group only when the last wave is another group.");
        }
        Integer min = in.getMinPlayers();
        if (min != null && (min < 2 || min > 14)) {
            throw field("minPlayers", "Choose a minimum of 2 to 14 players.");
        }
        return new Settings(
                rule,
                Boolean.TRUE.equals(in.getLastAfterLateCancel()),
                subgroups,
                opens,
                closes,
                late,
                in.getWaveMinutes().getValue(),
                lastWave,
                otherGroup,
                min);
    }

    /** Whether cancelling becomes late before a game that starts at {@code start} on its day. */
    static boolean lateBeforeStart(Time lateAfter, LocalTime start) {
        return lateAfter.minutes() < start.getHour() * 60 + start.getMinute();
    }

    /**
     * When cancelling becomes late for a game that starts at {@code startsAt}: {@code lateAfter.daysBefore} days before
     * the game's day in Cluj, at {@code lateAfter.time} local time.
     */
    static Instant lateFrom(Time lateAfter, Instant startsAt) {
        LocalDate day = startsAt.atZone(GameService.CLUJ).toLocalDate();
        return day.minusDays(lateAfter.daysBefore())
                .atTime(lateAfter.time())
                .atZone(GameService.CLUJ)
                .toInstant();
    }

    private static Time time(String name, SignUpTimeDto in) {
        if (in == null || in.getDaysBefore() == null || in.getTime() == null) {
            throw field(name, "Choose a day and a time.");
        }
        if (in.getDaysBefore() < 0 || in.getDaysBefore() > MAX_DAYS_BEFORE) {
            throw field(name + ".daysBefore", "Choose the game's day or up to 2 days before.");
        }
        LocalTime time;
        try {
            time = LocalTime.parse(in.getTime(), HH_MM);
        } catch (DateTimeParseException e) {
            throw field(name + ".time", "Choose a time on the hour or half hour.");
        }
        if (time.getMinute() % 30 != 0) {
            throw field(name + ".time", "Choose a time on the hour or half hour.");
        }
        return new Time(in.getDaysBefore(), time);
    }

    private static ApiException field(String name, String message) {
        return ProblemHandler.fieldProblem("signUp." + name, message);
    }
}
