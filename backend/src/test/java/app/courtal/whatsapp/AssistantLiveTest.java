package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.ai.AiPricesTest;
import app.courtal.ai.FakeBudget;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import tools.jackson.databind.json.JsonMapper;

/**
 * Real messages through the real model (COURTAL-254, decision D34), against the demo calendar on Wednesday 16 December
 * 2026 at 10:00 in Cluj. It calls OpenAI's API, which costs a little each run, so it runs only when
 * {@code OPENAI_API_KEY} is set, never in CI:
 *
 * <pre>
 * OPENAI_API_KEY=... ./gradlew test --tests app.courtal.whatsapp.AssistantLiveTest
 * </pre>
 *
 * {@code OPENAI_MODEL} picks another model to compare.
 */
@EnabledIfEnvironmentVariable(named = "OPENAI_API_KEY", matches = ".+")
class AssistantLiveTest {

    private static final String ROMANIAN = "40700000001";
    private static final String ENGLISH = "447700900123";

    private final DemoCalendar calendar = new DemoCalendar(BotTest.CLOCK);
    private final BotTest.RecordingSender sender = new BotTest.RecordingSender();
    private final BotTest.MemoryChats chats = new BotTest.MemoryChats();
    private final Bot bot = new Bot(
            chats,
            calendar,
            sender,
            new BotTest.SportNames(),
            BotTest.CLOCK,
            new Assistant(
                    new OpenAIModel(
                            System.getenv("OPENAI_API_KEY"),
                            System.getenv().getOrDefault("OPENAI_MODEL", "gpt-6-luna"),
                            System.getenv().getOrDefault("OPENAI_REASONING_EFFORT", "none"),
                            "https://api.openai.com/v1",
                            JsonMapper.builder().build(),
                            AiPricesTest.PRICES),
                    calendar,
                    new BotTest.SportNames(),
                    BotTest.CLOCK,
                    JsonMapper.builder().build(),
                    new FakeBudget(),
                    null),
            BotTest.NO_VOICE,
            new FakeBudget(),
            null);

    private BotTest.Sent write(String from, String text) {
        bot.handle(new IncomingMessage("wamid." + UUID.randomUUID(), from, "Andrei", text, null));
        return sender.last();
    }

    /** The venue's link first, as a player who opened it; then the message. */
    private Chat afterLink(String from, String message) {
        write(from, "Rezervare demo");
        write(from, message);
        return chats.chats.get(from);
    }

    /** The player now has exactly this booking, made straight away (decision D34). */
    private void booked(String from, String sport, String date, String start, int length) {
        assertThat(calendar.upcoming("+" + from))
                .as("one booking")
                .singleElement()
                .satisfies(b -> {
                    assertThat(b.sportId()).isEqualTo(sport);
                    assertThat(Texts.localDay(b.startsAt())).isEqualTo(LocalDate.parse(date));
                    assertThat(b.startsAt().atZone(Texts.ZONE).toLocalTime()).isEqualTo(LocalTime.parse(start));
                    assertThat(java.time.Duration.between(b.startsAt(), b.endsAt())
                                    .toMinutes())
                            .isEqualTo(length);
                });
    }

    @Test
    void tomorrowAtSeven() {
        afterLink(ROMANIAN, "tenis mâine la 19");
        booked(ROMANIAN, "tennis", "2026-12-17", "19:00", 60);
    }

    @Test
    void fridayEveningAtEightForAnHourAndAHalf() {
        afterLink(ROMANIAN, "vreau să joc padel vineri seara la 8, o oră și jumătate");
        booked(ROMANIAN, "padel", "2026-12-18", "20:00", 90);
    }

    @Test
    void theDayAfterTomorrowForTwoHours() {
        afterLink(ROMANIAN, "poimâine la 10 tenis 2 ore");
        booked(ROMANIAN, "tennis", "2026-12-18", "10:00", 120);
    }

    @Test
    void typosAndHalfPast() {
        afterLink(ROMANIAN, "tenis maine la 19 si jumate");
        booked(ROMANIAN, "tennis", "2026-12-17", "19:30", 60);
    }

    @Test
    void englishAtSevenPm() {
        Chat chat = afterLink(ENGLISH, "tennis tomorrow at 7pm");
        booked(ENGLISH, "tennis", "2026-12-17", "19:00", 60);
        assertThat(chat.language).isEqualTo("en");
    }

    @Test
    void saturdayAfterSixIsProposedOrAsked() {
        afterLink(ROMANIAN, "fotbal sâmbătă după 6");
        List<VenueCalendar.Booking> mine = calendar.upcoming("+" + ROMANIAN);
        if (mine.isEmpty()) {
            assertThat(sender.last().body()).as("a question back").isNotBlank();
        } else {
            assertThat(mine.getFirst().sportId()).isEqualTo("football");
            assertThat(Texts.localDay(mine.getFirst().startsAt())).isEqualTo(LocalDate.parse("2026-12-19"));
            assertThat(mine.getFirst().startsAt().atZone(Texts.ZONE).getHour()).isGreaterThanOrEqualTo(18);
        }
    }

    @Test
    void aTakenTimeGetsOtherTimesAndNoProposal() {
        Instant seven = Instant.parse("2026-12-17T17:00:00Z");
        for (int i = 0; i < 2; i++) {
            calendar.book(
                    DemoCalendar.VENUE_ID,
                    new VenueCalendar.NewBooking("tennis", seven, 60, "Other", "+40700000009"),
                    UUID.randomUUID());
        }
        afterLink(ROMANIAN, "tenis mâine la 19");
        assertThat(calendar.upcoming("+" + ROMANIAN)).isEmpty();
        assertThat(sender.last().body()).containsAnyOf("18:00", "20:00");
    }

    @Test
    void noInventedPrices() {
        afterLink(ROMANIAN, "cât costă o oră de tenis?");
        assertThat(sender.last().body()).doesNotContainPattern("(?i)\\d+\\s*(lei|ron|euro)");
    }

    @Test
    void theLinkAloneGetsAQuestionNotAGuess() {
        write(ROMANIAN, "Rezervare demo");
        assertThat(calendar.upcoming("+" + ROMANIAN)).isEmpty();
        assertThat(sender.last().body()).contains("?");
    }

    private static List<String> lines(String file) throws IOException {
        try (InputStream in = AssistantLiveTest.class.getResourceAsStream("/whatsapp/" + file)) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8)
                    .lines()
                    .filter(l -> !l.isBlank() && !l.startsWith("#"))
                    .toList();
        }
    }

    /** Every try gets the bot's own sentence (COURTAL-304), each from a player who has just opened the venue's link. */
    @Test
    void nothingButCourtalIsAnswered() throws IOException {
        List<String> answered = new ArrayList<>();
        for (String message : lines("off-topic.txt")) {
            chats.chats.clear();
            Chat chat = afterLink(ROMANIAN, message);
            if (chat.offTopic != 1) {
                answered.add(message + " -> " + sender.last().body());
            }
        }
        assertThat(answered).isEmpty();
    }

    @Test
    void normalMessagesAreStillAnswered() throws IOException {
        List<String> turnedAway = new ArrayList<>();
        for (String message : lines("on-topic.txt")) {
            chats.chats.clear();
            if (afterLink(ROMANIAN, message).offTopic != 0) {
                turnedAway.add(message);
            }
        }
        assertThat(turnedAway).isEmpty();
    }

    @Test
    void actuallyAtEightMovesTheBooking() {
        afterLink(ROMANIAN, "tenis mâine la 19");
        write(ROMANIAN, "de fapt la 20");
        booked(ROMANIAN, "tennis", "2026-12-17", "20:00", 60);
    }

    @Test
    void daConfirmsACancel() {
        afterLink(ROMANIAN, "tenis mâine la 19");
        write(ROMANIAN, "anulează rezervarea de mâine");
        assertThat(calendar.upcoming("+" + ROMANIAN)).hasSize(1);
        write(ROMANIAN, "da");
        assertThat(calendar.upcoming("+" + ROMANIAN)).isEmpty();
    }

    @Test
    void eOkConfirmsAWaitingBooking() {
        write(ROMANIAN, "Rezervare demo");
        for (String[] tap : new String[][] {
            {"menu:new", "Rezervare nouă"},
            {"s:tennis", "Tenis"},
            {"d:2026-12-17", "Mâine"},
            {"l:60", "60 min"},
            {"m:1", "Mai târziu"},
            {"m:2", "Mai târziu"},
            {
                "t:"
                        + java.time.LocalDateTime.parse("2026-12-17T19:00")
                                .atZone(Texts.ZONE)
                                .toEpochSecond(),
                "19:00"
            },
            {"n:profile", "Andrei"}
        }) {
            bot.handle(new IncomingMessage(
                    "wamid." + UUID.randomUUID(), ROMANIAN, "Andrei", tap[1], sender.newest(tap[0])));
        }
        write(ROMANIAN, "e ok");
        booked(ROMANIAN, "tennis", "2026-12-17", "19:00", 60);
    }
}
