package app.courtal.game;

import java.time.Instant;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * "Add to calendar": one game as an iCalendar file (RFC 5545). Times are local Europe/Bucharest times with the time
 * zone's rules included, so Apple Calendar, Google Calendar and Outlook all agree, including across daylight saving.
 */
@Component
public class CalendarFiles {

    static final DateTimeFormatter LOCAL = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss");
    static final DateTimeFormatter UTC = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'");

    /** Europe/Bucharest: EET (UTC+2), and EEST (UTC+3) from the last Sunday of March to the last Sunday of October. */
    static final String BUCHAREST = String.join(
            "\r\n",
            "BEGIN:VTIMEZONE",
            "TZID:Europe/Bucharest",
            "BEGIN:DAYLIGHT",
            "TZOFFSETFROM:+0200",
            "TZOFFSETTO:+0300",
            "TZNAME:EEST",
            "DTSTART:19700329T030000",
            "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
            "END:DAYLIGHT",
            "BEGIN:STANDARD",
            "TZOFFSETFROM:+0300",
            "TZOFFSETTO:+0200",
            "TZNAME:EET",
            "DTSTART:19701025T040000",
            "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
            "END:STANDARD",
            "END:VTIMEZONE");

    /** What goes in the file. {@code sequence} grows with every change, so calendars take the newest version. */
    public record Event(
            UUID gameId,
            String title,
            Instant startsAt,
            Instant endsAt,
            String location,
            String link,
            boolean cancelled,
            int sequence,
            Instant stamp) {}

    public String render(Event e) {
        StringBuilder ics = new StringBuilder();
        line(ics, "BEGIN:VCALENDAR");
        line(ics, "VERSION:2.0");
        line(ics, "PRODID:-//Courtal//Courtal//EN");
        line(ics, "CALSCALE:GREGORIAN");
        ics.append(BUCHAREST).append("\r\n");
        line(ics, "BEGIN:VEVENT");
        line(ics, "UID:" + e.gameId() + "@courtal.app");
        line(ics, "DTSTAMP:" + UTC.format(e.stamp().atOffset(ZoneOffset.UTC)));
        line(ics, "SEQUENCE:" + e.sequence());
        line(ics, "DTSTART;TZID=Europe/Bucharest:" + local(e.startsAt()));
        line(ics, "DTEND;TZID=Europe/Bucharest:" + local(e.endsAt()));
        line(ics, "SUMMARY:" + escape(e.title()));
        line(ics, "LOCATION:" + escape(e.location()));
        line(ics, "DESCRIPTION:" + escape(e.link()));
        line(ics, "URL:" + e.link());
        line(ics, "STATUS:" + (e.cancelled() ? "CANCELLED" : "CONFIRMED"));
        line(ics, "END:VEVENT");
        line(ics, "END:VCALENDAR");
        return ics.toString();
    }

    static String local(Instant instant) {
        return LOCAL.format(ZonedDateTime.ofInstant(instant, GameService.CLUJ));
    }

    /** Backslash, semicolon, comma and line breaks are escaped in text values. */
    static String escape(String text) {
        return text.replace("\\", "\\\\")
                .replace(";", "\\;")
                .replace(",", "\\,")
                .replace("\r\n", "\\n")
                .replace("\n", "\\n");
    }

    /** Lines longer than 75 bytes are folded: continued on the next line after a space. */
    static void line(StringBuilder out, String content) {
        byte[] bytes = content.getBytes(java.nio.charset.StandardCharsets.UTF_8);
        if (bytes.length <= 75) {
            out.append(content).append("\r\n");
            return;
        }
        StringBuilder current = new StringBuilder();
        int size = 0;
        boolean first = true;
        for (int i = 0; i < content.length(); ) {
            int cp = content.codePointAt(i);
            String ch = new String(Character.toChars(cp));
            int len = ch.getBytes(java.nio.charset.StandardCharsets.UTF_8).length;
            int limit = first ? 75 : 74; // continuation lines start with a space
            if (size + len > limit) {
                out.append(first ? "" : " ").append(current).append("\r\n");
                current.setLength(0);
                size = 0;
                first = false;
            }
            current.append(ch);
            size += len;
            i += Character.charCount(cp);
        }
        out.append(first ? "" : " ").append(current).append("\r\n");
    }
}
