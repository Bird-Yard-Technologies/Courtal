package app.courtal.game;

import app.courtal.api.model.SignUpReasonDto;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * The group's rule for who plays (P12-S5, F2): the order in which the members who signed up get the spots, and the
 * reason for each place. Pure, so each rule can be tested on its own.
 *
 * <ul>
 *   <li>{@code first_come}: sign-up order; a spot is given as soon as someone signs up, while there is one.
 *   <li>{@code rotation}: the subgroup with priority this game first, as they sign up and at once; then the other
 *       subgroups, then members without a subgroup, each in sign-up order.
 *   <li>{@code sat_out_first}: who signed up for the previous game and did not play, then everyone else.
 *   <li>{@code reliable_first}: fewest late cancellations and no-shows in the group's games of the last 90 days.
 *   <li>{@code organiser_picks}: nobody gets a spot until the organiser moves them; everyone waits, in sign-up order.
 * </ul>
 *
 * With {@code lastAfterLateCancel}, under any rule but {@code organiser_picks}, who cancelled late or did not come in
 * the previous game goes last.
 */
final class WhoPlays {

    private WhoPlays() {}

    /** What the rule needs to know about this game and the last one. */
    record Context(
            String rule,
            boolean lastAfterLateCancel,
            String prioritySubgroup,
            Map<UUID, String> subgroups,
            Set<UUID> satOutLastTime,
            Set<UUID> lateLastTime,
            Map<UUID, Integer> unreliable) {

        static Context firstCome() {
            return new Context("first_come", false, null, Map.of(), Set.of(), Set.of(), Map.of());
        }
    }

    /** Someone waiting for a spot: who, and when they signed up. */
    record Candidate(UUID membershipId, UUID userId, String positionId, Instant signedUpAt) {}

    /** A candidate in the rule's order, with the reason for their place. */
    record Ranked(Candidate candidate, SignUpReasonDto reason) {}

    /** Where a candidate ends up when the list is decided: in, or among the reserves, and why. */
    record Placed(Candidate candidate, boolean in, SignUpReasonDto reason) {}

    /**
     * Decides the list: in the rule's order, each candidate takes a free spot of their position ({@code free}, keyed
     * by position id, {@code ""} with positions off) while there is one; the others become reserves in that order.
     * With {@code organiser_picks} nobody gets a spot.
     */
    static List<Placed> decide(Context c, List<Candidate> candidates, Map<String, Integer> free) {
        Map<String, Integer> left = new java.util.HashMap<>(free);
        List<Placed> placed = new ArrayList<>();
        for (Ranked r : order(c, candidates)) {
            String key = r.candidate().positionId() == null ? "" : r.candidate().positionId();
            boolean in = givesSpots(c) && left.getOrDefault(key, 0) > 0;
            if (in) {
                left.merge(key, -1, Integer::sum);
            }
            placed.add(new Placed(r.candidate(), in, r.reason()));
        }
        return placed;
    }

    /** Whether the rule hands out the spots, or only the organiser does. */
    static boolean givesSpots(Context c) {
        return !"organiser_picks".equals(c.rule());
    }

    /** Whether this member gets a free spot as soon as they sign up, before the list is decided. */
    static boolean takesAtOnce(Context c, UUID userId) {
        return switch (c.rule()) {
            case "first_come" -> !lastBecauseLate(c, userId);
            case "rotation" ->
                c.prioritySubgroup() != null
                        && c.prioritySubgroup().equals(c.subgroups().get(userId))
                        && !lastBecauseLate(c, userId);
            default -> false;
        };
    }

    /** The candidates in the order they get the spots, each with the reason for their place. */
    static List<Ranked> order(Context c, List<Candidate> candidates) {
        List<Ranked> ranked = new ArrayList<>();
        for (Candidate x : candidates) {
            ranked.add(new Ranked(x, reason(c, x.userId())));
        }
        Comparator<Ranked> bySignUp = Comparator.comparing(
                        (Ranked r) -> r.candidate().signedUpAt())
                .thenComparing(r -> r.candidate().membershipId());
        Comparator<Ranked> order = Comparator.comparingInt(
                        (Ranked r) -> lastBecauseLate(c, r.candidate().userId()) ? 1 : 0)
                .thenComparingInt(r -> group(c, r.candidate().userId()))
                .thenComparingInt(r -> "reliable_first".equals(c.rule())
                        ? c.unreliable().getOrDefault(r.candidate().userId(), 0)
                        : 0)
                .thenComparing(bySignUp);
        ranked.sort(order);
        return ranked;
    }

    /** The rule's tier for this member: smaller goes first. */
    private static int group(Context c, UUID userId) {
        return switch (c.rule()) {
            case "rotation" -> {
                String subgroup = c.subgroups().get(userId);
                if (subgroup == null) {
                    yield 2;
                }
                yield subgroup.equals(c.prioritySubgroup()) ? 0 : 1;
            }
            case "sat_out_first" -> c.satOutLastTime().contains(userId) ? 0 : 1;
            default -> 0;
        };
    }

    private static SignUpReasonDto reason(Context c, UUID userId) {
        if (lastBecauseLate(c, userId)) {
            return SignUpReasonDto.CANCELLED_LATE_LAST_TIME;
        }
        return switch (c.rule()) {
            case "rotation" -> {
                String subgroup = c.subgroups().get(userId);
                if (subgroup == null) {
                    yield SignUpReasonDto.NO_SUBGROUP;
                }
                yield subgroup.equals(c.prioritySubgroup())
                        ? SignUpReasonDto.PRIORITY_GROUP
                        : SignUpReasonDto.SIGN_UP_ORDER;
            }
            case "sat_out_first" ->
                c.satOutLastTime().contains(userId) ? SignUpReasonDto.SAT_OUT_LAST_TIME : SignUpReasonDto.SIGN_UP_ORDER;
            case "reliable_first" ->
                c.unreliable().getOrDefault(userId, 0) == 0
                        ? SignUpReasonDto.MOST_RELIABLE
                        : SignUpReasonDto.SIGN_UP_ORDER;
            default -> SignUpReasonDto.SIGN_UP_ORDER;
        };
    }

    private static boolean lastBecauseLate(Context c, UUID userId) {
        return c.lastAfterLateCancel() && givesSpots(c) && c.lateLastTime().contains(userId);
    }

    /** The subgroup with priority in the game that is {@code earlierGames} games into its series: A, B, A, B, ... */
    static String priority(int subgroupCount, int earlierGames) {
        return String.valueOf((char) ('a' + Math.floorMod(earlierGames, subgroupCount)));
    }
}
