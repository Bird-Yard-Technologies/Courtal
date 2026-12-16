package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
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
                            JsonMapper.builder().build()),
                    calendar,
                    new BotTest.SportNames(),
                    BotTest.CLOCK,
                    JsonMapper.builder().build()));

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

    private static void proposed(Chat chat, String sport, String date, String start, int length) {
        assertThat(chat.step).as("a proposal waiting for the tap").isIn(Chat.Step.CONFIRM, Chat.Step.NAME);
        assertThat(chat.sportId).isEqualTo(sport);
        assertThat(chat.day).isEqualTo(LocalDate.parse(date));
        assertThat(chat.startsAt.atZone(Texts.ZONE).toLocalTime()).isEqualTo(LocalTime.parse(start));
        assertThat(chat.lengthMinutes).isEqualTo(length);
    }

    @Test
    void tomorrowAtSeven() {
        proposed(afterLink(ROMANIAN, "tenis mâine la 19"), "tennis", "2026-12-17", "19:00", 60);
    }

    @Test
    void fridayEveningAtEightForAnHourAndAHalf() {
        proposed(
                afterLink(ROMANIAN, "vreau să joc padel vineri seara la 8, o oră și jumătate"),
                "padel",
                "2026-12-18",
                "20:00",
                90);
    }

    @Test
    void theDayAfterTomorrowForTwoHours() {
        proposed(afterLink(ROMANIAN, "poimâine la 10 tenis 2 ore"), "tennis", "2026-12-18", "10:00", 120);
    }

    @Test
    void typosAndHalfPast() {
        proposed(afterLink(ROMANIAN, "tenis maine la 19 si jumate"), "tennis", "2026-12-17", "19:30", 60);
    }

    @Test
    void englishAtSevenPm() {
        Chat chat = afterLink(ENGLISH, "tennis tomorrow at 7pm");
        proposed(chat, "tennis", "2026-12-17", "19:00", 60);
        assertThat(chat.language).isEqualTo("en");
    }

    @Test
    void saturdayAfterSixIsProposedOrAsked() {
        Chat chat = afterLink(ROMANIAN, "fotbal sâmbătă după 6");
        if (chat.step == Chat.Step.CONFIRM || chat.step == Chat.Step.NAME) {
            assertThat(chat.sportId).isEqualTo("football");
            assertThat(chat.day).isEqualTo(LocalDate.parse("2026-12-19"));
            assertThat(chat.startsAt.atZone(Texts.ZONE).getHour()).isGreaterThanOrEqualTo(18);
        } else {
            assertThat(sender.last().body()).as("a question back").isNotBlank();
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
        Chat chat = afterLink(ROMANIAN, "tenis mâine la 19");
        assertThat(chat.step).isNotEqualTo(Chat.Step.CONFIRM);
        assertThat(sender.last().body()).containsAnyOf("18:00", "20:00");
    }

    @Test
    void noInventedPrices() {
        afterLink(ROMANIAN, "cât costă o oră de tenis?");
        assertThat(sender.last().body()).doesNotContainPattern("(?i)\\d+\\s*(lei|ron|euro)");
    }
}
