package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.courtal.IntegrationTest;
import app.courtal.user.Language;
import app.courtal.user.User;
import app.courtal.user.UserRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;

class GameRepositoryTest extends IntegrationTest {

    @Autowired
    GameRepository games;

    @Autowired
    UserRepository users;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    TransactionTemplate tx;

    UUID andrei;
    UUID ioana;

    @BeforeEach
    void people() {
        andrei = tx.execute(s -> users.save(new User("andrei@example.com", "Andrei", Language.ro))
                .getId());
        ioana = tx.execute(s ->
                users.save(new User("ioana@example.com", "Ioana", Language.en)).getId());
    }

    @AfterEach
    void cleanUp() {
        jdbc.update("DELETE FROM games");
        jdbc.update("DELETE FROM users");
    }

    /** The screenshots' Football 6v6 at Făget, Saturday 19:00 Bucharest time. */
    Game football(UUID organiser) {
        Game g = new Game(organiser, InviteCodes.next(), LinkJoin.instant);
        g.setSportId("football");
        g.setFormatId("6v6");
        g.setPositionsEnabled(true);
        g.setLevelId("int");
        g.setCityId("cluj");
        g.setVenue("faget", null);
        g.setCourt(Court.have);
        g.setStartsAt(Instant.parse("2026-12-12T17:00:00Z"));
        g.setLengthMinutes(90);
        return g;
    }

    @Test
    void createsAGameWithPositionsAndSpotsAndReadsItBack() {
        UUID id = tx.execute(s -> {
            Game g = football(andrei);
            g.addMembership(MembershipRole.organiser, MembershipSource.organiser, MembershipStatus.accepted)
                    .setUserId(andrei);
            g.getMemberships().getLast().setPositionId("gk");
            Membership vlad = g.addMembership(
                    MembershipRole.player, MembershipSource.added_by_organiser, MembershipStatus.accepted);
            vlad.setGuestName("Vlad");
            vlad.setPositionId("def");
            Membership io =
                    g.addMembership(MembershipRole.player, MembershipSource.invite_link, MembershipStatus.accepted);
            io.setUserId(ioana);
            io.setPositionId("fwd");
            return games.save(g).getId();
        });

        Game read = tx.execute(s -> {
            Game g = games.findWithMembershipsById(id).orElseThrow();
            g.getMemberships().forEach(m -> m.getAvailability().size());
            return g;
        });
        assertThat(read.getInviteCode()).matches("[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}");
        assertThat(read.getStatus()).isEqualTo(GameStatus.scheduled);
        assertThat(read.isOpenToEveryone()).isFalse();
        assertThat(read.getRepeat()).isEqualTo(Repeat.once);
        assertThat(read.getEndsAt()).isEqualTo(Instant.parse("2026-12-12T18:30:00Z"));
        assertThat(read.getCreatedAt()).isNotNull();
        assertThat(read.getMemberships())
                .extracting(Membership::getPositionId, Membership::getRole, Membership::getGuestName)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple("gk", MembershipRole.organiser, null),
                        org.assertj.core.groups.Tuple.tuple("def", MembershipRole.player, "Vlad"),
                        org.assertj.core.groups.Tuple.tuple("fwd", MembershipRole.player, null));
        assertThat(games.findByInviteCode(read.getInviteCode())).isPresent();
        assertThat(jdbc.queryForObject("SELECT visibility FROM games WHERE id = ?", String.class, id))
                .isEqualTo("private");
    }

    @Test
    void findOneLaterGamesKeepTheirDaysWindowsAndPlayerAvailability() {
        UUID id = tx.execute(s -> {
            Game g = football(andrei);
            g.setCourt(Court.find_later);
            g.setStartsAt(null);
            g.setCandidateDays(List.of(LocalDate.parse("2026-12-10"), LocalDate.parse("2026-12-11")));
            g.setTimeWindowIds(List.of("afternoon", "evening"));
            g.setOpenToEveryone(true);
            g.setPublicPositionIds(List.of("def", "mid"));
            Membership io =
                    g.addMembership(MembershipRole.player, MembershipSource.invite_link, MembershipStatus.accepted);
            io.setUserId(ioana);
            io.getAvailability().add(new Membership.Availability(LocalDate.parse("2026-12-11"), "evening"));
            return games.save(g).getId();
        });

        Game read = tx.execute(s -> {
            Game g = games.findWithMembershipsById(id).orElseThrow();
            g.getMemberships().forEach(m -> m.getAvailability().size());
            return g;
        });
        assertThat(read.getStartsAt()).isNull();
        assertThat(read.getCandidateDays())
                .containsExactly(LocalDate.parse("2026-12-10"), LocalDate.parse("2026-12-11"));
        assertThat(read.getTimeWindowIds()).containsExactly("afternoon", "evening");
        assertThat(read.isOpenToEveryone()).isTrue();
        assertThat(read.getPublicPositionIds()).containsExactly("def", "mid");
        assertThat(read.getMemberships().getFirst().getAvailability())
                .containsExactly(new Membership.Availability(LocalDate.parse("2026-12-11"), "evening"));
    }

    @Test
    void theDatabaseRefusesGamesThatBreakTheRules() {
        assertRefused(() -> {
            Game g = football(andrei);
            g.setVenue("faget", "Also a typed name"); // both a venue and a typed name
            return g;
        });
        assertRefused(() -> {
            Game g = football(andrei);
            g.setVenue(null, null); // neither
            return g;
        });
        assertRefused(() -> {
            Game g = football(andrei);
            g.setStartsAt(null); // "I have a court" needs a start
            return g;
        });
        assertRefused(() -> {
            Game g = football(andrei);
            g.setSportId("tennis"); // tennis has no 6v6
            return g;
        });
        assertRefused(() -> {
            Game g = football(andrei);
            g.setLengthMinutes(45);
            return g;
        });
    }

    void assertRefused(java.util.function.Supplier<Game> game) {
        assertThatThrownBy(() -> tx.executeWithoutResult(s -> games.saveAndFlush(game.get())))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void aSpotNeedsSomeoneAndAPersonHoldsOneSpotPerGame() {
        assertThatThrownBy(() -> tx.executeWithoutResult(s -> {
                    Game g = football(andrei);
                    g.addMembership(
                            MembershipRole.player, MembershipSource.added_by_organiser, MembershipStatus.accepted);
                    games.saveAndFlush(g);
                }))
                .isInstanceOf(DataIntegrityViolationException.class);

        assertThatThrownBy(() -> tx.executeWithoutResult(s -> {
                    Game g = football(andrei);
                    g.addMembership(MembershipRole.player, MembershipSource.invite_link, MembershipStatus.accepted)
                            .setUserId(ioana);
                    g.addMembership(MembershipRole.player, MembershipSource.invite_link, MembershipStatus.requested)
                            .setUserId(ioana);
                    games.saveAndFlush(g);
                }))
                .isInstanceOf(DataIntegrityViolationException.class);

        // After leaving, the same person may come back.
        tx.executeWithoutResult(s -> {
            Game g = football(andrei);
            g.addMembership(MembershipRole.player, MembershipSource.invite_link, MembershipStatus.left)
                    .setUserId(ioana);
            g.addMembership(MembershipRole.player, MembershipSource.invite_link, MembershipStatus.accepted)
                    .setUserId(ioana);
            games.saveAndFlush(g);
        });
    }

    @Test
    void inviteCodesAreUniqueAndReadable() {
        Set<String> codes = new HashSet<>();
        for (int i = 0; i < 2000; i++) {
            String code = InviteCodes.next();
            assertThat(code).hasSize(6).doesNotContainAnyWhitespaces().matches("[^01OIL]+");
            codes.add(code);
        }
        assertThat(codes).hasSizeGreaterThan(1990);

        String taken = tx.execute(s -> games.save(football(andrei)).getInviteCode());
        assertThat(games.existsByInviteCode(taken)).isTrue();
        assertThatThrownBy(() -> tx.executeWithoutResult(s -> {
                    Game copy = new Game(andrei, taken, LinkJoin.approval);
                    Game base = football(andrei);
                    copy.setSportId(base.getSportId());
                    copy.setFormatId(base.getFormatId());
                    copy.setLevelId("int");
                    copy.setCityId("cluj");
                    copy.setVenue("faget", null);
                    copy.setCourt(Court.have);
                    copy.setStartsAt(base.getStartsAt());
                    copy.setLengthMinutes(60);
                    games.saveAndFlush(copy);
                }))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void deletingAnAccountKeepsTheirSpotsAsAFormerPlayer() {
        UUID gameId = tx.execute(s -> {
            Game g = football(andrei);
            g.addMembership(MembershipRole.organiser, MembershipSource.organiser, MembershipStatus.accepted)
                    .setUserId(andrei);
            g.addMembership(MembershipRole.player, MembershipSource.invite_link, MembershipStatus.accepted)
                    .setUserId(ioana);
            return games.save(g).getId();
        });

        jdbc.update("UPDATE memberships SET former_player = true WHERE user_id = ?", ioana);
        tx.executeWithoutResult(s -> users.deleteById(ioana));

        assertThat(jdbc.queryForObject(
                        "SELECT count(*) FROM memberships WHERE game_id = ? AND user_id IS NULL AND former_player",
                        Integer.class,
                        gameId))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM memberships WHERE game_id = ?", Integer.class, gameId))
                .isEqualTo(2);
    }
}
