package app.courtal.whatsapp;

import app.courtal.management.SameTime;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * The bot's words in Romanian and English (decision D4), and dates and times in {@code Europe/Bucharest}. Times are
 * "19:00-20:00", with a plain hyphen; no middle dots, dashes or exclamation marks (AGENTS.md section 4).
 */
@Component
class Texts {

    static final ZoneId ZONE = ZoneId.of("Europe/Bucharest");

    private static final String[] DAYS_EN = {
        "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"
    };
    private static final String[] DAYS_RO = {"luni", "marți", "miercuri", "joi", "vineri", "sâmbătă", "duminică"};
    private static final String[] DAYS_EN_SHORT = {"Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"};
    private static final String[] DAYS_RO_SHORT = {"Lun", "Mar", "Mie", "Joi", "Vin", "Sâm", "Dum"};
    private static final String[] MONTHS_EN = {
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December"
    };
    private static final String[] MONTHS_RO = {
        "ianuarie",
        "februarie",
        "martie",
        "aprilie",
        "mai",
        "iunie",
        "iulie",
        "august",
        "septembrie",
        "octombrie",
        "noiembrie",
        "decembrie"
    };
    private static final String[] MONTHS_EN_SHORT = {
        "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    };
    private static final String[] MONTHS_RO_SHORT = {
        "ian", "feb", "mar", "apr", "mai", "iun", "iul", "aug", "sep", "oct", "nov", "dec"
    };

    private final JdbcTemplate jdbc;
    private volatile Map<String, String[]> sports;

    Texts(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Lower case, without diacritics: "Bază" and "baza" read the same. */
    static String fold(String s) {
        return java.text.Normalizer.normalize(s == null ? "" : s, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(java.util.Locale.ROOT)
                .trim();
    }

    /** The text in the chat's language: {@code ro} or {@code en}. */
    static String t(Chat chat, String en, String ro) {
        return chat.romanian() ? ro : en;
    }

    /** "Tennis" or "Tenis", from the seed's sports. */
    String sport(Chat chat, String sportId) {
        Map<String, String[]> names = sports;
        if (names == null) {
            Map<String, String[]> loaded = new HashMap<>();
            jdbc.query("SELECT id, name_en, name_ro FROM sports", rs -> {
                loaded.put(rs.getString(1), new String[] {rs.getString(2), rs.getString(3)});
            });
            sports = names = loaded;
        }
        String[] n = names.get(sportId);
        return n == null ? sportId : chat.romanian() ? n[1] : n[0];
    }

    /** "Friday 18 December" or "vineri 18 decembrie". */
    static String day(Chat chat, LocalDate d) {
        int w = d.getDayOfWeek().getValue() - 1;
        int m = d.getMonthValue() - 1;
        return chat.romanian()
                ? DAYS_RO[w] + " " + d.getDayOfMonth() + " " + MONTHS_RO[m]
                : DAYS_EN[w] + " " + d.getDayOfMonth() + " " + MONTHS_EN[m];
    }

    /** "1 January" or "1 ianuarie". */
    static String date(Chat chat, LocalDate d) {
        return d.getDayOfMonth() + " " + (chat.romanian() ? MONTHS_RO : MONTHS_EN)[d.getMonthValue() - 1];
    }

    /** "today", "tomorrow", then "Friday 18 December"; or "azi", "mâine", "vineri 18 decembrie". For what is spoken. */
    static String dayNear(Chat chat, LocalDate d, LocalDate today) {
        if (d.equals(today)) {
            return t(chat, "today", "azi");
        }
        return d.equals(today.plusDays(1)) ? t(chat, "tomorrow", "mâine") : day(chat, d);
    }

    /** "Today", "Tomorrow", then "Fri 18 Dec"; or "Azi", "Mâine", "Vin 18 dec". */
    static String dayShort(Chat chat, LocalDate d, LocalDate today) {
        if (d.equals(today)) {
            return t(chat, "Today", "Azi");
        }
        if (d.equals(today.plusDays(1))) {
            return t(chat, "Tomorrow", "Mâine");
        }
        int w = d.getDayOfWeek().getValue() - 1;
        int m = d.getMonthValue() - 1;
        return chat.romanian()
                ? DAYS_RO_SHORT[w] + " " + d.getDayOfMonth() + " " + MONTHS_RO_SHORT[m]
                : DAYS_EN_SHORT[w] + " " + d.getDayOfMonth() + " " + MONTHS_EN_SHORT[m];
    }

    /** "150 lei", or in Romanian "150 de lei", "15 lei" and "1 leu". */
    static String lei(Chat chat, int ron) {
        if (!chat.romanian()) {
            return ron + (ron == 1 ? " leu" : " lei");
        }
        int lastTwo = ron % 100;
        return ron == 1 ? "1 leu" : ron + (ron >= 20 && (lastTwo == 0 || lastTwo >= 20) ? " de lei" : " lei");
    }

    /** "Friday 18 December at 15:00" or "vineri 18 decembrie la 15:00". */
    static String moment(Chat chat, Instant i) {
        return day(chat, localDay(i)) + t(chat, " at ", " la ") + time(i);
    }

    /** Until when the player can cancel by themselves. */
    static Instant cancelUntil(VenueCalendar.Venue venue, Instant startsAt) {
        return startsAt.minus(java.time.Duration.ofMinutes(venue.rules().cancelNoticeMinutes()));
    }

    /** Too late to cancel here: until when it was possible, and whom to call. */
    static String tooLateToCancel(Chat chat, VenueCalendar.Venue venue, Instant startsAt) {
        String until = moment(chat, cancelUntil(venue, startsAt));
        return t(
                        chat,
                        "It's too late to cancel here: that was possible until " + until + ". ",
                        "E prea târziu să anulezi aici: se putea până " + until + ". ")
                + call(chat, venue);
    }

    /** What the player is asked before a booking moves. */
    static String moveQuestion(
            Chat chat, String venue, VenueCalendar.Booking old, Instant startsAt, Instant endsAt, int priceRon) {
        String now = day(chat, localDay(startsAt)) + ", " + hours(startsAt, endsAt);
        String before = day(chat, localDay(old.startsAt())) + ", " + hours(old.startsAt(), old.endsAt());
        String cost = priceRon == 0 ? "" : ", " + lei(chat, priceRon);
        if (old.priceRon() > 0 && old.priceRon() != priceRon) {
            cost += t(chat, " instead of ", " în loc de ") + lei(chat, old.priceRon());
        }
        return t(
                chat,
                "Shall I move your booking at " + venue + " from " + before + " to " + now + cost + "?",
                "Mut rezervarea ta de la " + venue + " de " + before + " pe " + now + cost + "?");
    }

    /** Added to that question when the new time is so close that it cannot be changed again here; else nothing. */
    static String lastChange(Chat chat, VenueCalendar.Venue venue, Instant startsAt, Instant now) {
        return cancelUntil(venue, startsAt).isAfter(now)
                ? ""
                : t(
                        chat,
                        " It's so close to the start that you can't move or cancel it here afterwards.",
                        " E atât de aproape de începere, că apoi nu o mai poți muta sau anula aici.");
    }

    /** Said once a booking has moved. */
    static String moved(Chat chat, String venue, VenueCalendar.Booking old, VenueCalendar.Booking b) {
        String now = when(chat, b.courtName(), b.startsAt(), b.endsAt());
        String before = day(chat, localDay(old.startsAt())) + ", " + hours(old.startsAt(), old.endsAt());
        return t(
                chat,
                "Moved: now " + now + ", at " + venue + ". It was " + before + "."
                        + (b.priceRon() > 0 ? " The price is " + lei(chat, b.priceRon()) + "." : ""),
                "Am mutat rezervarea: acum " + now + ", la " + venue + ". Înainte era " + before + "."
                        + (b.priceRon() > 0 ? " Prețul e " + lei(chat, b.priceRon()) + "." : ""));
    }

    /** "Sună la Baza demo Courtal: 0264 000 000.", without the number when Courtal has none. */
    static String call(Chat chat, VenueCalendar.Venue venue) {
        String number = venue.phone() == null ? "" : ": " + venue.phone();
        return t(chat, "Call " + venue.name() + number + ".", "Sună la " + venue.name() + number + ".");
    }

    static String capital(String s) {
        return s.isEmpty() ? s : s.substring(0, 1).toUpperCase(java.util.Locale.ROOT) + s.substring(1);
    }

    /** "19:00-20:00". */
    /** "Ai deja atunci: Tenis simplu, 18:00-19:30." Empty when the player has nothing at that time. */
    static String already(Chat chat, List<SameTime.Plan> plans) {
        if (plans.isEmpty()) {
            return "";
        }
        return t(chat, "You already have then: ", "Ai deja atunci: ")
                + plans.stream()
                        .map(p -> (p.game()
                                        ? t(chat, p.titleEn(), p.titleRo())
                                        : t(chat, "a court at ", "un teren la ") + p.venueName())
                                + ", " + hours(p.startsAt(), p.endsAt()))
                        .collect(Collectors.joining("; "))
                + ".";
    }

    static String hours(Instant start, Instant end) {
        return time(start) + "-" + time(end);
    }

    static String time(Instant i) {
        ZonedDateTime z = i.atZone(ZONE);
        return "%02d:%02d".formatted(z.getHour(), z.getMinute());
    }

    static LocalDate localDay(Instant i) {
        return i.atZone(ZONE).toLocalDate();
    }

    /** "Teren 1, Friday 18 December, 19:00-20:00". */
    static String when(Chat chat, String court, Instant start, Instant end) {
        String w = day(chat, localDay(start)) + ", " + hours(start, end);
        return court == null || court.isBlank() ? w : court + ", " + w;
    }
}
