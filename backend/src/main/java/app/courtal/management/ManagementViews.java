package app.courtal.management;

import app.courtal.api.model.ClosedDayDto;
import app.courtal.api.model.CourtSurfaceDto;
import app.courtal.api.model.ManagedBookingRulesDto;
import app.courtal.api.model.ManagedCourtDto;
import app.courtal.api.model.ManagedPriceDto;
import app.courtal.api.model.ManagedPriceExtraDto;
import app.courtal.api.model.ManagedPricesDto;
import app.courtal.api.model.ManagedVenueAppBookingsDto;
import app.courtal.api.model.ManagedVenueDto;
import app.courtal.api.model.ManagedVenueWhatsAppDto;
import app.courtal.api.model.OpeningDayDto;
import app.courtal.api.model.OpeningHoursDto;
import app.courtal.api.model.OpeningIntervalDto;
import app.courtal.api.model.VenueCourtBookingDto;
import app.courtal.management.Availability.Interval;
import app.courtal.management.CalendarStore.Court;
import app.courtal.management.CalendarStore.Venue;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.OptionalInt;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** The calendar's answers in the contract's shapes (COURTAL-234, COURTAL-236, COURTAL-250). */
@Component
public class ManagementViews {

    static final OpeningDayDto.WeekdayEnum[] WEEKDAYS = OpeningDayDto.WeekdayEnum.values();
    private static final int WEEK = 7;

    private final CalendarStore store;
    private final CourtPrices prices;
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final String whatsappNumber;

    ManagementViews(
            CalendarStore store,
            CourtPrices prices,
            JdbcTemplate jdbc,
            Clock clock,
            @Value("${courtal.whatsapp.display-number:}") String whatsappNumber) {
        this.store = store;
        this.prices = prices;
        this.jdbc = jdbc;
        this.clock = clock;
        this.whatsappNumber = whatsappNumber.replaceAll("[^0-9]", "");
    }

    public ManagedVenueDto venue(Venue v, LocalDate today) {
        List<ManagedCourtDto> courts =
                store.courts(v.id(), true).stream().map(this::court).toList();
        List<ClosedDayDto> closed = jdbc.query(
                "SELECT id, day, court_id, reason FROM closed_days WHERE venue_id = ? AND day >= ? ORDER BY day",
                (rs, i) -> new ClosedDayDto(
                        rs.getObject("id", UUID.class),
                        rs.getDate("day").toLocalDate(),
                        rs.getObject("court_id", UUID.class),
                        rs.getString("reason")),
                v.id(),
                today);
        return new ManagedVenueDto(
                v.id(),
                v.slug(),
                v.name(),
                courts,
                hours(store.openingHours(v.id(), null)),
                closed,
                rules(v),
                prices(prices.rules(v.id())),
                new ManagedVenueWhatsAppDto(v.whatsappEnabled(), link(v.slug())),
                new ManagedVenueAppBookingsDto(v.appBookingsEnabled()),
                v.courtalVenueId() != null,
                v.about());
    }

    /** How courts are booked in the app, by the venue's id in Courtal's list; only the venues that have it on. */
    public Map<String, VenueCourtBookingDto> bookableInApp() {
        Map<String, VenueCourtBookingDto> out = new HashMap<>();
        for (Venue v : store.appVenues()) {
            List<Court> courts = store.courts(v.id(), true);
            List<String> sports = courts.stream()
                    .flatMap(c -> c.sportIds().stream())
                    .distinct()
                    .toList();
            if (!sports.isEmpty()) {
                out.putIfAbsent(v.courtalVenueId(), bookable(v, courts, sports));
            }
        }
        return out;
    }

    /** The number of courts, their prices and surfaces are of those open in the coming week (COURTAL-353). */
    private VenueCourtBookingDto bookable(Venue v, List<Court> all, List<String> sports) {
        LocalDate today = LocalDate.now(clock.withZone(Availability.ZONE));
        List<UUID> closed = store.closedThrough(v.id(), today, WEEK);
        List<Court> open = all.stream().filter(c -> !closed.contains(c.id())).toList();
        // With all of them closed for a while, it still says how many there are.
        List<Court> courts = open.isEmpty() ? all : open;
        Map<Integer, List<Interval>> hours = store.openingHours(v.id(), null);
        Map<Court, Map<Integer, List<Interval>>> byCourt = new LinkedHashMap<>();
        for (Court c : courts) {
            Map<Integer, List<Interval>> own = store.openingHours(v.id(), c.id());
            byCourt.put(c, own.isEmpty() ? hours : own);
        }
        OptionalInt from = prices.lowest(v.id(), byCourt, today, WEEK);
        boolean known = courts.stream().allMatch(c -> c.indoor() != null);
        return new VenueCourtBookingDto(
                sports,
                rules(v),
                courts.size(),
                known ? (int) courts.stream().filter(Court::indoor).count() : null,
                courts.stream()
                        .map(Court::surface)
                        .filter(Objects::nonNull)
                        .distinct()
                        .map(CourtSurfaceDto::fromValue)
                        .toList(),
                from.isPresent() ? from.getAsInt() : null,
                hours(hours),
                v.about());
    }

    public ManagedCourtDto court(Court c) {
        Map<Integer, List<Interval>> own = store.openingHours(c.venueId(), c.id());
        return new ManagedCourtDto(
                        c.id(),
                        c.name(),
                        c.sportIds(),
                        c.surface() == null ? null : CourtSurfaceDto.fromValue(c.surface()),
                        c.indoor(),
                        c.pricePerHourRon(),
                        own.isEmpty() ? null : hours(own))
                .version(version(c, own));
    }

    /** Of the court's whole row in Settings. Not its place in the order, which is saved on its own. */
    private static String version(Court c, Map<Integer, List<Interval>> own) {
        return Versions.of(Arrays.asList(c.name(), c.sportIds(), c.surface(), c.indoor(), c.pricePerHourRon(), own));
    }

    public static OpeningHoursDto hours(Map<Integer, List<Interval>> byWeekday) {
        List<OpeningDayDto> days = new ArrayList<>();
        for (int d = 1; d <= 7; d++) {
            days.add(new OpeningDayDto(
                    WEEKDAYS[d - 1],
                    byWeekday.getOrDefault(d, List.of()).stream()
                            .map(ManagementViews::interval)
                            .toList()));
        }
        return new OpeningHoursDto(days).version(Versions.of(byWeekday));
    }

    public static OpeningIntervalDto interval(Interval i) {
        return new OpeningIntervalDto(time(i.opens()), time(i.closes()));
    }

    /** The venue's prices by hour, day and season, and its extras (COURTAL-269). */
    static ManagedPricesDto prices(List<CourtPrices.Rule> rules) {
        List<ManagedPriceDto> prices = new ArrayList<>();
        List<ManagedPriceExtraDto> extras = new ArrayList<>();
        for (CourtPrices.Rule r : rules) {
            if (r.extra()) {
                extras.add(new ManagedPriceExtraDto(
                        r.courtIds(),
                        r.weekdays().stream()
                                .map(d -> ManagedPriceExtraDto.WeekdaysEnum.values()[d - 1])
                                .toList(),
                        time(r.fromMinute()),
                        time(r.toMinute()),
                        r.firstDay(),
                        r.lastDay(),
                        r.perHourRon()));
            } else {
                prices.add(new ManagedPriceDto(
                        r.courtIds(),
                        r.weekdays().stream()
                                .map(d -> ManagedPriceDto.WeekdaysEnum.values()[d - 1])
                                .toList(),
                        time(r.fromMinute()),
                        time(r.toMinute()),
                        r.firstDay(),
                        r.lastDay(),
                        r.perHourRon(),
                        r.memberPerHourRon()));
            }
        }
        return new ManagedPricesDto(prices, extras).version(CourtPrices.version(rules));
    }

    static String time(int minute) {
        return "%02d:%02d".formatted(minute / 60, minute % 60);
    }

    public static ManagedBookingRulesDto rules(Venue v) {
        return new ManagedBookingRulesDto(
                        ManagedBookingRulesDto.SlotStepMinutesEnum.fromValue(v.slotStepMinutes()),
                        v.lengthsMinutes(),
                        v.minNoticeMinutes(),
                        v.maxDaysAhead(),
                        v.cancelNoticeMinutes())
                .version(Versions.of(List.of(
                        v.slotStepMinutes(),
                        v.lengthsMinutes(),
                        v.minNoticeMinutes(),
                        v.maxDaysAhead(),
                        v.cancelNoticeMinutes())));
    }

    /** The venue's WhatsApp link, with its message typed in; null while the server has no WhatsApp number set. */
    public URI link(String slug) {
        if (whatsappNumber.isEmpty()) {
            return null;
        }
        return URI.create("https://wa.me/" + whatsappNumber + "?text="
                + URLEncoder.encode("Rezervare " + slug, StandardCharsets.UTF_8).replace("+", "%20"));
    }
}
