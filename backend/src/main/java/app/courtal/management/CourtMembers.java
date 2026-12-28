package app.courtal.management;

import app.courtal.common.error.ApiException;
import app.courtal.common.error.ProblemHandler;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * The members of a venue (COURTAL-298): customers with an "abonament", who pay the member's price for a booking on a
 * day it is valid. A member is known by their phone number, however the booking is made.
 */
@Component
public class CourtMembers {

    /** Valid from the first to the last day, both included. */
    public record Member(UUID id, UUID venueId, String name, String phone, LocalDate firstDay, LocalDate lastDay) {

        String version() {
            return Versions.of(this);
        }
    }

    private static final RowMapper<Member> MEMBER = (rs, i) -> new Member(
            rs.getObject("id", UUID.class),
            rs.getObject("venue_id", UUID.class),
            rs.getString("name"),
            rs.getString("phone"),
            rs.getDate("first_day").toLocalDate(),
            rs.getDate("last_day").toLocalDate());

    private final JdbcTemplate jdbc;

    CourtMembers(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** The membership of this phone number that is valid on the day a booking starts. */
    public Optional<Member> on(UUID venueId, String phone, Instant startsAt) {
        if (phone == null) {
            return Optional.empty();
        }
        LocalDate day = startsAt.atZone(Availability.ZONE).toLocalDate();
        return jdbc
                .query(
                        "SELECT * FROM court_members WHERE venue_id = ? AND phone = ? AND ? BETWEEN first_day AND last_day",
                        MEMBER,
                        venueId,
                        phone,
                        day)
                .stream()
                .findFirst();
    }

    /** The membership of this phone number, also one that has ended or not begun: a number has one at a venue. */
    public Optional<Member> of(UUID venueId, String phone) {
        return phone == null
                ? Optional.empty()
                : jdbc
                        .query("SELECT * FROM court_members WHERE venue_id = ? AND phone = ?", MEMBER, venueId, phone)
                        .stream()
                        .findFirst();
    }

    /** Everyone with a membership, also one that has ended, by name. */
    public List<Member> all(UUID venueId) {
        return jdbc.query("SELECT * FROM court_members WHERE venue_id = ? ORDER BY lower(name), id", MEMBER, venueId);
    }

    public Member add(UUID venueId, String name, String phone, LocalDate firstDay, LocalDate lastDay) {
        checkDays(firstDay, lastDay);
        UUID id = UUID.randomUUID();
        String number = number(phone);
        try {
            jdbc.update(
                    "INSERT INTO court_members (id, venue_id, name, phone, first_day, last_day) VALUES (?, ?, ?, ?, ?, ?)",
                    id,
                    venueId,
                    name.strip(),
                    number,
                    firstDay,
                    lastDay);
        } catch (DuplicateKeyException e) {
            throw alreadyAMember();
        }
        return own(venueId, id);
    }

    /** Saves a member, if they are still as they were read with {@code version}; {@code null} saves them anyway. */
    @Transactional
    public Member change(
            UUID venueId, UUID id, String version, String name, String phone, LocalDate firstDay, LocalDate lastDay) {
        // One at a time, so the second to save sees what the first did.
        jdbc.queryForList(
                "SELECT id FROM court_members WHERE id = ? AND venue_id = ? FOR UPDATE", UUID.class, id, venueId);
        Versions.check(version, own(venueId, id).version(), "member-changed");
        checkDays(firstDay, lastDay);
        try {
            jdbc.update(
                    "UPDATE court_members SET name = ?, phone = ?, first_day = ?, last_day = ? WHERE id = ?",
                    name.strip(),
                    number(phone),
                    firstDay,
                    lastDay,
                    id);
        } catch (DuplicateKeyException e) {
            throw alreadyAMember();
        }
        return own(venueId, id);
    }

    public void delete(UUID venueId, UUID id) {
        own(venueId, id);
        jdbc.update("DELETE FROM court_members WHERE id = ?", id);
    }

    /** Forgets every member of a venue: a member without a name and phone is nobody, so the whole row goes. */
    public void forgetAll(UUID venueId) {
        jdbc.update("DELETE FROM court_members WHERE venue_id = ?", venueId);
    }

    /** Forgets this person's memberships at every venue. */
    public void forget(String phone) {
        jdbc.update("DELETE FROM court_members WHERE phone = ?", phone);
    }

    private Member own(UUID venueId, UUID id) {
        return jdbc.query("SELECT * FROM court_members WHERE id = ? AND venue_id = ?", MEMBER, id, venueId).stream()
                .findFirst()
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND, "member-not-found", "Member not found", "This member does not exist."));
    }

    private static void checkDays(LocalDate firstDay, LocalDate lastDay) {
        if (lastDay.isBefore(firstDay)) {
            throw ProblemHandler.fieldProblem("lastDay", "The last day must not be before the first.");
        }
    }

    private static String number(String typed) {
        return Phones.normalize(typed)
                .orElseThrow(() -> ProblemHandler.fieldProblem("phone", "This is not a phone number."));
    }

    private static ApiException alreadyAMember() {
        return new ApiException(
                HttpStatus.CONFLICT,
                "already-a-member",
                "Already a member",
                "Someone with this phone number is already a member. Change their dates instead.");
    }
}
