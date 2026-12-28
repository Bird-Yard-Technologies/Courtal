package app.courtal.notification;

import app.courtal.user.Language;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * The short texts of notifications, in English and Romanian (D4). Plain sentences in the kit's tone: no exclamation
 * marks, no dashes. {@code count} is how many events a notification groups.
 */
public final class NotificationTexts {

    private NotificationTexts() {}

    public static String joinRequest(Language lang, int count, String name, String title) {
        if (lang == Language.ro) {
            return count == 1
                    ? name + " a cerut un loc în " + title
                    : ro(count, "persoane") + " au cerut un loc în " + title;
        }
        return count == 1 ? name + " asked to join " + title : count + " people asked to join " + title;
    }

    public static String requestAccepted(Language lang, String organiser, String title) {
        return lang == Language.ro ? organiser + " te-a acceptat în " + title : organiser + " accepted you in " + title;
    }

    public static String requestDeclined(Language lang, String organiser, String title) {
        return lang == Language.ro
                ? organiser + " nu a acceptat cererea ta pentru " + title
                : organiser + " declined your request for " + title;
    }

    /**
     * "Andrei changed Football 6v6 (time, place): Tuesday 29 December at 20:30, Făget Sport Arena." What changed, by the
     * names of the change log, and always the time and place as they are now, so the last of several changes in a row
     * leaves out nothing (COURTAL-364, COURTAL-403). Without a time yet: "Check the details."
     */
    public static String gameChanged(
            Language lang, String organiser, String title, Set<String> changed, ZonedDateTime start, String venue) {
        boolean ro = lang == Language.ro;
        List<String> what = new ArrayList<>();
        for (String[] thing : CHANGED) {
            String name = ro ? thing[1] : thing[2];
            if (changed.contains(thing[0]) && !what.contains(name)) {
                what.add(name);
            }
        }
        return organiser
                + (ro ? " a schimbat " : " changed ")
                + title
                + (what.isEmpty() ? "" : " (" + String.join(", ", what) + ")")
                + whenAndWhere(lang, start, venue);
    }

    /** What an edit changes: its name in the change log, in Romanian and in English. */
    private static final String[][] CHANGED = {
        {"startsAt", "ora", "time"},
        {"candidateDays", "zilele și orele", "days and times"},
        {"timeWindows", "zilele și orele", "days and times"},
        {"lengthMinutes", "durata", "length"},
        {"venue", "locul", "place"},
        {"city", "locul", "place"},
        {"court", "terenul", "court"},
        {"format", "formatul", "format"},
        {"positionsEnabled", "pozițiile", "positions"},
        {"level", "nivelul", "level"},
        {"repeat", "repetarea", "repeating"},
        {"lateCancelHours", "anularea târzie", "late cancelling"},
        {"openToEveryone", "cine poate intra", "who can join"},
        {"publicPositions", "cine poate intra", "who can join"},
        {"linkJoin", "cine poate intra", "who can join"},
        {"notes", "nota", "notes"},
    };

    /** "Andrei cancelled the court booked for Tennis singles: Tuesday 29 December at 19:00, Gheorgheni. The game stays." */
    public static String gameCourtCancelled(
            Language lang, String organiser, String title, ZonedDateTime start, String venue) {
        return organiser
                + (lang == Language.ro ? " a anulat terenul rezervat pentru " : " cancelled the court booked for ")
                + title
                + whenAndWhere(lang, start, venue)
                + (lang == Language.ro ? " Meciul rămâne." : " The game stays.");
    }

    /** "Andrei added you to Football 6v6: Tuesday 29 December at 20:30, Făget Sport Arena." */
    public static String addedToGame(Language lang, String organiser, String title, ZonedDateTime start, String venue) {
        return organiser
                + (lang == Language.ro ? " te-a adăugat în " : " added you to ")
                + title
                + whenAndWhere(lang, start, venue);
    }

    private static String whenAndWhere(Language lang, ZonedDateTime start, String venue) {
        if (start == null) {
            return lang == Language.ro ? ". Vezi detaliile." : ". Check the details.";
        }
        return ": " + day(lang, start) + (lang == Language.ro ? ", la " : " at ") + time(start)
                + (venue == null ? "" : ", " + venue) + ".";
    }

    /**
     * "Andrei cancelled Football 6v6: Tuesday 29 December at 20:30, Făget Sport Arena." With several games in the same
     * sport it must be clear which one is off (COURTAL-384). A game without a time yet has only its name.
     */
    public static String gameCancelled(
            Language lang, String organiser, String title, ZonedDateTime start, String venue, Integer paidRon) {
        return organiser
                + (lang == Language.ro ? " a anulat " : " cancelled ")
                + title
                + (start != null ? whenAndWhere(lang, start, venue) : paidRon != null ? "." : "")
                + talkAboutTheMoney(lang, organiser, paidRon);
    }

    /** After a player who had paid is out of the game: Courtal moves no money. */
    private static String talkAboutTheMoney(Language lang, String organiser, Integer paidRon) {
        return paidRon == null
                ? ""
                : lang == Language.ro
                        ? " Ai plătit " + paidRon + " RON. Vorbește cu " + organiser + " despre bani."
                        : " You paid " + paidRon + " RON. Talk to " + organiser + " about the money.";
    }

    public static String paymentRequest(Language lang, String organiser, int amountRon, String title) {
        return lang == Language.ro
                ? organiser + " ți-a cerut " + amountRon + " RON pentru " + title
                : organiser + " asked you to pay " + amountRon + " RON for " + title;
    }

    public static String paymentReminder(Language lang, String organiser, int amountRon, String title) {
        return lang == Language.ro
                ? "Mai ai de plătit " + amountRon + " RON lui " + organiser + " pentru " + title
                : "You still owe " + organiser + " " + amountRon + " RON for " + title;
    }

    /**
     * "Clubul de Tenis Enjoy moved your booking to Tuesday 29 December at 19:00, Teren 1." (COURTAL-274), and for the
     * court of a game that is now at another time: "Change your game's time too." {@code newPriceRon} is what it costs
     * now, when the move changed that.
     */
    public static String courtBookingMoved(
            Language lang,
            String venue,
            ZonedDateTime start,
            ZonedDateTime end,
            String court,
            Integer newPriceRon,
            boolean gameIsOff) {
        // The end too: the venue may have changed only the length (COURTAL-427).
        String times = time(start) + "-" + time(end);
        String more = newPriceRon == null
                ? ""
                : lang == Language.ro
                        ? " Prețul e acum " + newPriceRon + " RON."
                        : " The price is now " + newPriceRon + " RON.";
        more += !gameIsOff ? "" : lang == Language.ro ? " Schimbă și ora meciului." : " Change your game's time too.";
        return lang == Language.ro
                ? venue + " ți-a mutat rezervarea: " + day(lang, start) + ", " + times + ", " + court + "." + more
                : venue + " moved your booking to " + day(lang, start) + ", " + times + ", " + court + "." + more;
    }

    /** {@code paid}: the venue still has the player's money. Courtal does not know how it goes back. */
    public static String courtBookingCancelled(
            Language lang, String venue, ZonedDateTime start, boolean paid, boolean gameIsOff) {
        String more = !paid
                ? ""
                : lang == Language.ro
                        ? " O plătiseși deja. Pentru bani, vorbește cu baza."
                        : " You had already paid. Ask the venue about your money.";
        more += !gameIsOff
                ? ""
                : lang == Language.ro ? " Meciul tău nu mai are teren." : " Your game has no court now.";
        return lang == Language.ro
                ? venue + " ți-a anulat rezervarea de " + day(lang, start) + ", la " + time(start) + "." + more
                : venue + " cancelled your booking for " + day(lang, start) + " at " + time(start) + "." + more;
    }

    /** The venue had cancelled it and brought it back. */
    public static String courtBookingRestored(
            Language lang, String venue, ZonedDateTime start, String court, boolean gameIsOff) {
        String more =
                !gameIsOff ? "" : lang == Language.ro ? " Schimbă și ora meciului." : " Change your game's time too.";
        return lang == Language.ro
                ? "Rezervarea ta la " + venue + " e din nou valabilă: " + day(lang, start) + ", la " + time(start)
                        + ", " + court + "." + more
                : "Your booking at " + venue + " is back: " + day(lang, start) + " at " + time(start) + ", " + court
                        + "." + more;
    }

    /**
     * "Booked: Teren 1, Clubul Enjoy, Tuesday 29 December, 19:00-20:00." On its own line, for the email's subject; then
     * the price and until when it can be changed, unless it is too late already.
     */
    public static String courtBookingMade(
            Language lang,
            String venue,
            String court,
            ZonedDateTime start,
            ZonedDateTime end,
            int priceRon,
            ZonedDateTime changeUntil) {
        boolean ro = lang == Language.ro;
        String first = (ro ? "Ai rezervat: " : "Booked: ") + court + ", " + venue + ", " + day(lang, start) + ", "
                + time(start) + "-" + time(end) + ".\n";
        String price = ro ? priceRon + " RON, plătești la bază. " : priceRon + " RON, paid at the venue. ";
        if (changeUntil == null) {
            return first
                    + price
                    + (ro
                            ? "Nu o mai poți muta sau anula în Courtal."
                            : "It is too late to move or cancel it in Courtal.");
        }
        return first
                + price
                + (ro
                        ? "O poți muta sau anula până " + day(lang, changeUntil) + ", la " + time(changeUntil) + "."
                        : "You can move or cancel it until " + day(lang, changeUntil) + " at " + time(changeUntil)
                                + ".");
    }

    /** "You have a court tomorrow at 19:00: Teren 1, Clubul Enjoy". */
    public static String courtReminder(
            Language lang, String venue, String court, ZonedDateTime start, LocalDate today) {
        return (lang == Language.ro ? "Ai teren " : "You have a court ") + when(lang, start, today) + ": " + court
                + ", " + venue;
    }

    /** court_free: "Free again: Tuesday 29 December, 19:00-20:00, at Enjoy." and that nobody holds it for them. */
    public static String courtFree(Language lang, String venue, ZonedDateTime start, ZonedDateTime end) {
        String when = day(lang, start) + ", " + time(start) + "-" + time(end);
        return lang == Language.ro
                ? "S-a eliberat: " + when + ", la " + venue
                        + ".\nOra nu e ținută pentru tine. O ia primul care o rezervă."
                : "Free again: " + when + ", at " + venue + ".\nIt is not held for you. The first to book it gets it.";
    }

    /** "Tuesday 29 December", "marți, 29 decembrie". */
    private static String day(Language lang, ZonedDateTime start) {
        return lang == Language.ro
                ? start.format(DateTimeFormatter.ofPattern("EEEE, d MMMM", Locale.forLanguageTag("ro")))
                : start.format(DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.ENGLISH));
    }

    /** D8: "Football 6v6 is on again on Wednesday 17 December at 19:00. Confirm your spot." */
    public static String nextGame(Language lang, String title, ZonedDateTime start) {
        String time = start.format(DateTimeFormatter.ofPattern("HH:mm"));
        if (lang == Language.ro) {
            String day = start.format(DateTimeFormatter.ofPattern("EEEE, d MMMM", Locale.forLanguageTag("ro")));
            return title + " se joacă din nou " + day + ", la " + time + ". Confirmă-ți locul.";
        }
        String day = start.format(DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.ENGLISH));
        return title + " is on again on " + day + " at " + time + ". Confirm your spot.";
    }

    /**
     * Sign-up opened for a game of a group (COURTAL-156): "Sign-up is open for Football 6v6 on Thursday 17 December at
     * 19:00. Sign up by Wednesday 20:00."
     */
    public static String signUpOpen(Language lang, String title, ZonedDateTime start, ZonedDateTime closes) {
        String time = time(start);
        String closesAt = time(closes);
        if (lang == Language.ro) {
            Locale ro = Locale.forLanguageTag("ro");
            String day = start.format(DateTimeFormatter.ofPattern("EEEE, d MMMM", ro));
            String by = closes.format(DateTimeFormatter.ofPattern("EEEE", ro));
            return "S-a deschis înscrierea la " + title + ", " + day + ", la " + time + ". Înscrie-te până " + by
                    + ", la " + closesAt + ".";
        }
        String day = start.format(DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.ENGLISH));
        String by = closes.format(DateTimeFormatter.ofPattern("EEEE", Locale.ENGLISH));
        return "Sign-up is open for " + title + " on " + day + " at " + time + ". Sign up by " + by + " " + closesAt
                + ".";
    }

    /**
     * To the organiser when sign-up closed below the group's minimum (COURTAL-190): "Football 6v6 on Thursday 17
     * December at 19:00 has 5 players, fewer than your minimum of 8. Play anyway or cancel the game."
     */
    public static String notEnoughPlayers(Language lang, String title, ZonedDateTime start, int players, int minimum) {
        String time = time(start);
        if (lang == Language.ro) {
            String day = start.format(DateTimeFormatter.ofPattern("EEEE, d MMMM", Locale.forLanguageTag("ro")));
            String who = players == 1 ? "un jucător" : ro(players, "jucători");
            return title + ", " + day + ", la " + time + ", are " + who + ", mai puțini decât minimul tău de " + minimum
                    + ". Joacă oricum sau anulează meciul.";
        }
        String day = start.format(DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.ENGLISH));
        String who = players == 1 ? "1 player" : players + " players";
        return title + " on " + day + " at " + time + " has " + who + ", fewer than your minimum of " + minimum
                + ". Play anyway or cancel the game.";
    }

    /**
     * To a group's members who have not answered, 3 hours before sign-up closes (COURTAL-190): "Sign-up for Football
     * 6v6 on Thursday 17 December at 19:00 closes at 20:00. Sign up, or choose Not this week."
     */
    public static String signUpReminder(Language lang, String title, ZonedDateTime start, ZonedDateTime closes) {
        String time = time(start);
        String closesAt = time(closes);
        if (lang == Language.ro) {
            String day = start.format(DateTimeFormatter.ofPattern("EEEE, d MMMM", Locale.forLanguageTag("ro")));
            return "Înscrierea la " + title + ", " + day + ", la " + time + ", se închide la " + closesAt
                    + ". Înscrie-te sau alege „Nu săptămâna asta”.";
        }
        String day = start.format(DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.ENGLISH));
        return "Sign-up for " + title + " on " + day + " at " + time + " closes at " + closesAt
                + ". Sign up, or choose Not this week.";
    }

    /**
     * The list of a group's game was decided: "You're in for Football 6v6 on Thursday 17 December at 19:00", or
     * "You're a reserve, number 2, for Football 6v6 on Thursday 17 December at 19:00".
     */
    public static String signUpResult(Language lang, String title, ZonedDateTime start, Integer reservePlace) {
        String time = time(start);
        if (lang == Language.ro) {
            String day = start.format(DateTimeFormatter.ofPattern("EEEE, d MMMM", Locale.forLanguageTag("ro")));
            String when = title + ", " + day + ", la " + time;
            return reservePlace == null ? "Joci la " + when : "Ești rezervă, numărul " + reservePlace + ", la " + when;
        }
        String when = title + " on " + start.format(DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.ENGLISH)) + " at "
                + time;
        return reservePlace == null
                ? "You're in for " + when
                : "You're a reserve, number " + reservePlace + ", for " + when;
    }

    /**
     * organiser_picks, to the organiser when the list is decided: "Choose who plays Football 6v6 on Thursday 17 December
     * at 19:00. 3 spots are free and 5 people are waiting."
     */
    public static String organiserToPick(Language lang, String title, ZonedDateTime start, int free, int waiting) {
        String time = time(start);
        if (lang == Language.ro) {
            String day = start.format(DateTimeFormatter.ofPattern("EEEE, d MMMM", Locale.forLanguageTag("ro")));
            String spots = free == 1 ? "Un loc e liber" : ro(free, "locuri") + " sunt libere";
            String people = waiting == 1 ? "o persoană așteaptă" : ro(waiting, "persoane") + " așteaptă";
            return "Alege cine joacă la " + title + ", " + day + ", la " + time + ". " + spots + " și " + people + ".";
        }
        String day = start.format(DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.ENGLISH));
        String spots = free == 1 ? "1 spot is free" : free + " spots are free";
        String people = waiting == 1 ? "1 person is waiting" : waiting + " people are waiting";
        return "Choose who plays " + title + " on " + day + " at " + time + ". " + spots + " and " + people + ".";
    }

    /**
     * A free spot offered in a wave of a replacement (COURTAL-158): "A defender spot opened in Football 6v6 on Thursday
     * 17 December at 19:00. The first to take it plays." {@code position} is the singular name, or null.
     */
    public static String spotOffer(
            Language lang, String title, ZonedDateTime start, String position, boolean asksOrganiser) {
        String time = time(start);
        if (lang == Language.ro) {
            String day = start.format(DateTimeFormatter.ofPattern("EEEE, d MMMM", Locale.forLanguageTag("ro")));
            return "S-a eliberat un loc" + (position == null ? "" : " de " + position) + " la " + title + ", " + day
                    + ", la " + time
                    + (asksOrganiser ? ". Deschide meciul ca să îl ceri." : ". Primul care îl ia joacă.");
        }
        String day = start.format(DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.ENGLISH));
        String spot = position == null
                ? "A spot"
                : ("aeiou".indexOf(Character.toLowerCase(position.charAt(0))) >= 0 ? "An " : "A ") + position + " spot";
        return spot + " opened in " + title + " on " + day + " at " + time
                + (asksOrganiser ? ". Open the game to ask for it." : ". The first to take it plays.");
    }

    /** To the others offered the spot, once someone took it: "The free spot in Football 6v6 on Thursday 17 December at 19:00 was taken". */
    public static String spotTaken(Language lang, String title, ZonedDateTime start) {
        if (lang == Language.ro) {
            return "Locul liber la " + title + ", " + roDay(start) + ", la " + time(start) + ", a fost luat";
        }
        return "The free spot in " + title + " on " + enDay(start) + " at " + time(start) + " was taken";
    }

    /** To the organiser: "Mara took the free spot in Football 6v6 on Thursday 17 December". */
    public static String spotFilled(Language lang, String name, String title, ZonedDateTime start) {
        if (lang == Language.ro) {
            return name + " a luat locul liber la " + title + ", " + roDay(start);
        }
        return name + " took the free spot in " + title + " on " + enDay(start);
    }

    /** To the organiser, when every wave passed: nobody took the spot, so they share the invite themselves. */
    public static String spotNotFilled(Language lang, String title, ZonedDateTime start) {
        if (lang == Language.ro) {
            return "Nimeni nu a luat locul liber la " + title + ", " + roDay(start)
                    + ". Trimite invitația ca să găsești pe cineva.";
        }
        return "Nobody took the free spot in " + title + " on " + enDay(start) + ". Share the invite to find someone.";
    }

    private static String roDay(ZonedDateTime start) {
        return start.format(DateTimeFormatter.ofPattern("EEEE, d MMMM", Locale.forLanguageTag("ro")));
    }

    private static String enDay(ZonedDateTime start) {
        return start.format(DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.ENGLISH));
    }

    /** The evening before (D29, Q5): "Football 6v6 tomorrow at 19:00, Făget Sport Arena". */
    public static String gameReminder(Language lang, String title, ZonedDateTime start, LocalDate today, String venue) {
        return title + " " + when(lang, start, today) + ", " + venue;
    }

    /**
     * Two hours before (D29, Q5), or three with a booked court (D35): "Football 6v6 starts at 19:00, in 2 hours". The hours are left out when the reminder
     * goes out late, so the text never says more time is left than there is.
     */
    public static String gameStartsSoon(Language lang, String title, ZonedDateTime start, long minutesLeft) {
        long hours = Math.round(minutesLeft / 60.0);
        boolean say = minutesLeft > 90;
        if (lang == Language.ro) {
            return title + " începe la " + time(start) + (say ? ", peste " + hours + " ore" : "");
        }
        return title + " starts at " + time(start) + (say ? ", in " + hours + " hours" : "");
    }

    /** To a player of a repeating game who has not confirmed this week's spot (D8), once, the evening before. */
    public static String confirmReminder(Language lang, String title, ZonedDateTime start, LocalDate today) {
        if (lang == Language.ro) {
            return "Confirmă-ți locul la " + title + " " + when(lang, start, today)
                    + " sau ieși, ca să poată juca altcineva";
        }
        return "Confirm your spot for " + title + " " + when(lang, start, today)
                + ", or leave so someone else can play";
    }

    /** To the organiser of a repeating game, the evening before: "2 players have not confirmed Football 6v6 tomorrow". */
    public static String notConfirmed(Language lang, int count, String title, ZonedDateTime start, LocalDate today) {
        if (lang == Language.ro) {
            String day = "de " + day(lang, start, today);
            return count == 1
                    ? "Un jucător nu și-a confirmat locul la " + title + " " + day
                    : ro(count, "jucători") + " nu și-au confirmat locul la " + title + " " + day;
        }
        String day = day(lang, start, today);
        return count == 1
                ? "1 player has not confirmed " + title + " " + day
                : count + " players have not confirmed " + title + " " + day;
    }

    /** "tomorrow at 19:00", or "today at 19:00" when a reminder of the evening before goes out after midnight. */
    private static String when(Language lang, ZonedDateTime start, LocalDate today) {
        return day(lang, start, today) + (lang == Language.ro ? " la " : " at ") + time(start);
    }

    private static String day(Language lang, ZonedDateTime start, LocalDate today) {
        if (start.toLocalDate().isAfter(today.plusDays(1))) {
            // An early start with a booked court is reminded two evenings before (D35).
            return day(lang, start);
        }
        boolean sameDay = start.toLocalDate().equals(today);
        if (lang == Language.ro) {
            return sameDay ? "azi" : "mâine";
        }
        return sameDay ? "today" : "tomorrow";
    }

    private static String time(ZonedDateTime start) {
        return start.format(DateTimeFormatter.ofPattern("HH:mm"));
    }

    /** A game fits one of the person's Find a match requests (decision D7). */
    public static String matchFound(Language lang, int count, String title) {
        if (lang == Language.ro) {
            return count == 1
                    ? "Un meci nou se potrivește cu cererea ta: " + title
                    : ro(count, "meciuri noi") + " se potrivesc cu cererea ta";
        }
        return count == 1 ? "A new game fits your request: " + title : count + " new games fit your request";
    }

    /**
     * To the organiser: "Vlad left Football 6v6. A defender spot is open." {@code position} is the position's singular
     * name in {@code lang}, or {@code null} for a game without named positions.
     */
    public static String playerLeft(Language lang, int count, String name, String title, String position) {
        if (lang == Language.ro) {
            if (count > 1) {
                return ro(count, "jucători") + " au ieșit din " + title + ". S-au eliberat " + ro(count, "locuri")
                        + ".";
            }
            return (name == null ? "Un jucător și-a șters contul și" : name) + " a ieșit din " + title
                    + ". S-a eliberat un loc" + (position == null ? "" : " de " + position) + ".";
        }
        if (count > 1) {
            return count + " players left " + title + ". " + count + " spots are open.";
        }
        String who = name == null ? "A player deleted their account and" : name;
        if (position == null) {
            return who + " left " + title + ". A spot is open.";
        }
        String article = "aeiou".indexOf(Character.toLowerCase(position.charAt(0))) >= 0 ? "An " : "A ";
        return who + " left " + title + ". " + article + position + " spot is open.";
    }

    /** To the organiser, when someone took a spot straight from the invite link (D2). */
    public static String playerJoined(Language lang, int count, String name, String title) {
        if (lang == Language.ro) {
            return count == 1 ? name + " a intrat în " + title : ro(count, "jucători") + " au intrat în " + title;
        }
        return count == 1 ? name + " joined " + title : count + " players joined " + title;
    }

    /** To the player the organiser removed. {@code paidRon}: what they had paid, or {@code null}. */
    public static String removedFromGame(
            Language lang, String organiser, String title, ZonedDateTime start, String venue, Integer paidRon) {
        boolean ro = lang == Language.ro;
        return organiser
                + (ro ? " te-a scos din " : " removed you from ")
                + title
                + at(lang, start, venue)
                + talkAboutTheMoney(lang, organiser, paidRon);
    }

    /** To the members of a group its organiser deleted, or whose organiser deleted their account (COURTAL-417). */
    public static String groupDeleted(Language lang, String group) {
        return lang == Language.ro
                ? "Grupul " + group + " a fost șters de organizator. Meciurile în care ești deja rămân."
                : "The organiser deleted the group " + group + ". You keep your place in games already made.";
    }

    /** To the reserves of a game whose group was deleted (COURTAL-402). */
    public static String leftOutWithGroup(
            Language lang, String group, String title, ZonedDateTime start, String venue) {
        return lang == Language.ro
                ? "Grupul " + group + " a fost șters. Nu mai ești rezervă la " + title + at(lang, start, venue)
                : "The group " + group + " was deleted. You are no longer a reserve for " + title
                        + at(lang, start, venue);
    }

    /** ": sat 12 dec, la 19:00, Făget Sport Arena.", or only the full stop for a game without a time. */
    private static String at(Language lang, ZonedDateTime start, String venue) {
        return start == null ? "." : whenAndWhere(lang, start, venue);
    }

    /** To a group's organiser, when someone asks to join through the group's link. {@code group} is its name. */
    public static String groupJoinRequest(Language lang, int count, String name, String group) {
        if (lang == Language.ro) {
            return count == 1
                    ? name + " a cerut să intre în grupul " + group
                    : ro(count, "persoane") + " au cerut să intre în grupul " + group;
        }
        return count == 1
                ? name + " asked to join the group " + group
                : count + " people asked to join the group " + group;
    }

    /** To someone the organiser invited from "people you played with". */
    public static String groupInvitation(Language lang, String organiser, String group) {
        return lang == Language.ro
                ? organiser + " te-a invitat în grupul " + group
                : organiser + " invited you to the group " + group;
    }

    /** To the person whose request to join the group the organiser accepted. */
    public static String groupRequestAccepted(Language lang, String organiser, String group) {
        return lang == Language.ro
                ? organiser + " te-a acceptat în grupul " + group
                : organiser + " accepted you in the group " + group;
    }

    public static String chatMessage(Language lang, int count, String title) {
        if (lang == Language.ro) {
            return count == 1 ? "Mesaj nou în " + title : ro(count, "mesaje noi") + " în " + title;
        }
        return count == 1 ? "New message in " + title : count + " new messages in " + title;
    }

    /**
     * The body of a notification email: the notification's text, one link and why the email came. The subject is the
     * text itself.
     */
    public static String email(Language lang, String text, String link) {
        if (lang == Language.ro) {
            return text + "\n\nDeschide în Courtal: " + link + "\n\n"
                    + "Primești acest email pentru că ai notificările pe email pornite. Le poți opri din setările de"
                    + " notificări din Courtal.\n";
        }
        return text + "\n\nOpen in Courtal: " + link + "\n\n"
                + "You get this email because email notifications are on. You can turn them off in Courtal's"
                + " notification settings.\n";
    }

    /** Romanian puts "de" between a number and its noun from 20 on, except after 1 to 19 in the last two digits. */
    static String ro(int count, String noun) {
        int lastTwo = count % 100;
        boolean de = count >= 20 && (lastTwo == 0 || lastTwo >= 20);
        return count + (de ? " de " : " ") + noun;
    }
}
