package app.courtal.notification;

/**
 * The freed hour a {@code court_free} notification opens (COURTAL-399), as the website's sheet writes it: the venue, the
 * sport, the length in minutes and the start in seconds since 1970, "enjoy:tennis:60:1798567200".
 */
final class CourtSheets {

    /** For a query with the notification as {@code n}; {@code NULL} for every other one. */
    static final String COLUMN = """
             (SELECT v.courtal_venue_id || ':' || a.sport_id || ':' || a.length_minutes || ':'
                     || extract(epoch FROM a.starts_at)::bigint
              FROM court_alerts a JOIN managed_venues v ON v.id = a.venue_id
              WHERE a.id = n.court_alert_id) AS court_sheet
            """;

    private CourtSheets() {}
}
