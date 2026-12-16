package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.api.model.SignUpReasonDto;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** COURTAL-157: each rule for who plays, with ties, positions and the people it names. */
class WhoPlaysTest {

    static final Instant T0 = Instant.parse("2027-01-11T16:00:00Z");

    /** People by name, each with an id and a time they signed up. */
    final Map<String, UUID> ids = new LinkedHashMap<>();

    UUID id(String name) {
        return ids.computeIfAbsent(name, n -> UUID.nameUUIDFromBytes(n.getBytes()));
    }

    /** {@code "Mara@3"}: Mara signed up 3 minutes after sign-up opened; {@code "Mara@3:gk"} for the goalkeeper. */
    List<WhoPlays.Candidate> signedUp(String... entries) {
        List<WhoPlays.Candidate> found = new ArrayList<>();
        for (String e : entries) {
            String[] nameAndRest = e.split("@");
            String[] minuteAndPosition = nameAndRest[1].split(":");
            UUID id = id(nameAndRest[0]);
            found.add(new WhoPlays.Candidate(
                    id,
                    id,
                    minuteAndPosition.length > 1 ? minuteAndPosition[1] : null,
                    T0.plusSeconds(60L * Integer.parseInt(minuteAndPosition[0]))));
        }
        return found;
    }

    String name(UUID id) {
        return ids.entrySet().stream()
                .filter(e -> e.getValue().equals(id))
                .findFirst()
                .orElseThrow()
                .getKey();
    }

    /** {@code "Mara in"}, {@code "Ioana reserve"}: the list as decided, in order. */
    List<String> decide(WhoPlays.Context c, Map<String, Integer> free, String... entries) {
        List<String> out = new ArrayList<>();
        for (WhoPlays.Placed p : WhoPlays.decide(c, signedUp(entries), free)) {
            out.add(name(p.candidate().userId()) + (p.in() ? " in" : " reserve"));
        }
        return out;
    }

    List<String> reasons(WhoPlays.Context c, String... entries) {
        List<String> out = new ArrayList<>();
        for (WhoPlays.Ranked r : WhoPlays.order(c, signedUp(entries))) {
            out.add(name(r.candidate().userId()) + " " + r.reason().getValue());
        }
        return out;
    }

    WhoPlays.Context rule(String rule) {
        return new WhoPlays.Context(rule, false, null, Map.of(), Set.of(), Set.of(), Map.of());
    }

    WhoPlays.Context rotation(String priority, Map<String, String> subgroups) {
        Map<UUID, String> byId = new HashMap<>();
        subgroups.forEach((name, s) -> byId.put(id(name), s));
        return new WhoPlays.Context("rotation", false, priority, byId, Set.of(), Set.of(), Map.of());
    }

    static Map<String, Integer> spots(int n) {
        return Map.of("", n);
    }

    // ---------------------------------------------------------------- first come

    @Test
    void firstComeIsSignUpOrderAndTiesGoByMembership() {
        WhoPlays.Context c = rule("first_come");
        assertThat(decide(c, spots(2), "Ioana@5", "Mara@1", "Radu@9"))
                .containsExactly("Mara in", "Ioana in", "Radu reserve");
        // Two people signing up in the same second: a fixed order, the same every time.
        List<String> tie = decide(c, spots(1), "Elena@2", "Dan@2");
        assertThat(decide(c, spots(1), "Dan@2", "Elena@2")).isEqualTo(tie);
        assertThat(WhoPlays.takesAtOnce(c, id("Mara"))).isTrue();
        assertThat(reasons(c, "Mara@1")).containsExactly("Mara sign_up_order");
    }

    @Test
    void positionsAreDecidedEachOnItsOwn() {
        WhoPlays.Context c = rule("first_come");
        assertThat(decide(
                        c,
                        Map.of("gk", 1, "fwd", 2),
                        "Mara@1:gk",
                        "Ioana@2:gk",
                        "Radu@3:fwd",
                        "Elena@4:fwd",
                        "Dan@5:fwd"))
                .containsExactly("Mara in", "Ioana reserve", "Radu in", "Elena in", "Dan reserve");
        assertThat(decide(c, Map.of("gk", 0), "Mara@1:gk")).containsExactly("Mara reserve");
    }

    // ---------------------------------------------------------------- rotation

    @Test
    void rotationPutsThePrioritySubgroupFirstThenTheOthersThenNoSubgroup() {
        WhoPlays.Context c = rotation("b", Map.of("Mara", "a", "Ioana", "b", "Radu", "b", "Elena", "a"));
        assertThat(reasons(c, "Mara@1", "Dan@2", "Ioana@3", "Elena@4", "Radu@5"))
                .containsExactly(
                        "Ioana priority_group",
                        "Radu priority_group",
                        "Mara sign_up_order",
                        "Elena sign_up_order",
                        "Dan no_subgroup");
        assertThat(WhoPlays.takesAtOnce(c, id("Ioana"))).isTrue();
        assertThat(WhoPlays.takesAtOnce(c, id("Mara"))).as("waits for closesAt").isFalse();
        assertThat(WhoPlays.takesAtOnce(c, id("Dan"))).isFalse();
    }

    @Test
    void morePriorityMembersThanSpots() {
        WhoPlays.Context c = rotation("a", Map.of("Mara", "a", "Ioana", "a", "Radu", "a", "Elena", "b"));
        assertThat(decide(c, spots(2), "Elena@1", "Radu@2", "Ioana@3", "Mara@4"))
                .containsExactly("Radu in", "Ioana in", "Mara reserve", "Elena reserve");
    }

    @Test
    void anEmptyPrioritySubgroupLeavesTheOthersInSignUpOrder() {
        WhoPlays.Context c = rotation("c", Map.of("Mara", "a", "Ioana", "b"));
        assertThat(decide(c, spots(1), "Ioana@1", "Mara@2", "Dan@3"))
                .containsExactly("Ioana in", "Mara reserve", "Dan reserve");
    }

    @Test
    void thePriorityMovesOnWithEachGame() {
        assertThat(List.of(
                        WhoPlays.priority(2, 0),
                        WhoPlays.priority(2, 1),
                        WhoPlays.priority(2, 2),
                        WhoPlays.priority(3, 4),
                        WhoPlays.priority(4, 3)))
                .containsExactly("a", "b", "a", "b", "d");
    }

    // ---------------------------------------------------------------- the others

    @Test
    void satOutFirstPutsLastTimesReservesFirst() {
        WhoPlays.Context c = new WhoPlays.Context(
                "sat_out_first", false, null, Map.of(), Set.of(id("Radu"), id("Dan")), Set.of(), Map.of());
        assertThat(reasons(c, "Mara@1", "Radu@7", "Ioana@2", "Dan@3"))
                .containsExactly(
                        "Dan sat_out_last_time", "Radu sat_out_last_time", "Mara sign_up_order", "Ioana sign_up_order");
        assertThat(decide(c, spots(2), "Mara@1", "Radu@7", "Ioana@2", "Dan@3"))
                .as("nobody who sat out waits again while someone who played is in")
                .containsExactly("Dan in", "Radu in", "Mara reserve", "Ioana reserve");
        assertThat(WhoPlays.takesAtOnce(c, id("Mara"))).isFalse();
    }

    @Test
    void reliableFirstCountsLateCancellationsAndNoShowsThenSignUpOrder() {
        WhoPlays.Context c = new WhoPlays.Context(
                "reliable_first",
                false,
                null,
                Map.of(),
                Set.of(),
                Set.of(),
                Map.of(id("Mara"), 2, id("Ioana"), 1, id("Radu"), 1));
        // Elena joined the group this week: no history, so nothing against her.
        assertThat(reasons(c, "Mara@1", "Ioana@5", "Radu@2", "Elena@9"))
                .containsExactly(
                        "Elena most_reliable", "Radu sign_up_order", "Ioana sign_up_order", "Mara sign_up_order");
    }

    @Test
    void organiserPicksGivesNoSpots() {
        WhoPlays.Context c = rule("organiser_picks");
        assertThat(decide(c, spots(3), "Mara@1", "Ioana@2")).containsExactly("Mara reserve", "Ioana reserve");
        assertThat(WhoPlays.takesAtOnce(c, id("Mara"))).isFalse();
        assertThat(WhoPlays.givesSpots(c)).isFalse();
    }

    @Test
    void whoCancelledLateLastTimeGoesLast() {
        WhoPlays.Context c =
                new WhoPlays.Context("first_come", true, null, Map.of(), Set.of(), Set.of(id("Mara")), Map.of());
        assertThat(reasons(c, "Mara@1", "Ioana@2", "Radu@3"))
                .containsExactly("Ioana sign_up_order", "Radu sign_up_order", "Mara cancelled_late_last_time");
        assertThat(WhoPlays.takesAtOnce(c, id("Mara"))).as("waits for closesAt").isFalse();
        assertThat(decide(c, spots(2), "Mara@1", "Ioana@2", "Radu@3"))
                .containsExactly("Ioana in", "Radu in", "Mara reserve");

        // Not with organiser_picks: there the organiser decides everything.
        WhoPlays.Context picks =
                new WhoPlays.Context("organiser_picks", true, null, Map.of(), Set.of(), Set.of(id("Mara")), Map.of());
        assertThat(WhoPlays.order(picks, signedUp("Mara@1")).getFirst().reason())
                .isEqualTo(SignUpReasonDto.SIGN_UP_ORDER);

        // Without lastAfterLateCancel the late cancellation does not count.
        WhoPlays.Context off = rule("first_come");
        assertThat(decide(off, spots(2), "Mara@1", "Ioana@2", "Radu@3"))
                .containsExactly("Mara in", "Ioana in", "Radu reserve");
    }
}
