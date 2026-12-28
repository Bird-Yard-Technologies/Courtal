package app.courtal.game;

import app.courtal.api.model.GameInputDto;
import app.courtal.reference.ReferenceData;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/** A game as the Organise form has it, and its ready-made invite message: for the app and for WhatsApp (COURTAL-284). */
@Component
public class GameForms {

    private final GameService games;
    private final GameFields fields;
    private final GameMapper mapper;
    private final InviteMessages messages;
    private final ReferenceData reference;
    private final JsonMapper json;
    private final Clock clock;

    GameForms(
            GameService games,
            GameFields fields,
            GameMapper mapper,
            InviteMessages messages,
            ReferenceData reference,
            JsonMapper json,
            Clock clock) {
        this.games = games;
        this.fields = fields;
        this.mapper = mapper;
        this.messages = messages;
        this.reference = reference;
        this.json = json;
        this.clock = clock;
    }

    /**
     * What to send to change only part of a game: every field as it is now. The people the organiser added are in it, as
     * an edit replaces them; those who joined by themselves are not, as they keep their spots.
     */
    @Transactional(readOnly = true)
    public GameInputDto of(UUID organiserId, UUID gameId) {
        Game g = games.get(organiserId, gameId);
        return json.convertValue(fields.of(g), GameInputDto.class);
    }

    /** The invite message of the organiser's game as it is now, with its link. */
    @Transactional(readOnly = true)
    public String invite(UUID organiserId, UUID gameId, String language) {
        Game game = games.get(organiserId, gameId);
        return messages.render(inviteInput(game, mapper.inviteLink(game)), language);
    }

    /** The message's inputs from the game as it is now, with days seen from today in Cluj. */
    private InviteMessages.Input inviteInput(Game game, String link) {
        Map<String, Integer> filled = new HashMap<>();
        game.getMemberships().stream()
                .filter(m -> m.getStatus() == MembershipStatus.accepted)
                .forEach(m -> filled.merge(m.getPositionId() == null ? "" : m.getPositionId(), 1, Integer::sum));
        String venue = game.getVenueId() != null ? reference.venueName(game.getVenueId()) : game.typedVenue();
        LocalDate today = LocalDate.now(clock.withZone(GameService.CLUJ));
        if (game.getCourt() == Court.find_later) {
            return new InviteMessages.Input(
                    game.getSportId(),
                    game.getFormatId(),
                    game.isPositionsEnabled(),
                    game.getLevelId(),
                    venue,
                    true,
                    null,
                    game.getRepeat().name(),
                    null,
                    game.getCandidateDays().stream()
                            .map(d -> InviteMessages.weekdayId(d.getDayOfWeek()))
                            .distinct()
                            .toList(),
                    game.getTimeWindowIds(),
                    filled,
                    link);
        }
        ZonedDateTime start = game.getStartsAt().atZone(GameService.CLUJ);
        return new InviteMessages.Input(
                game.getSportId(),
                game.getFormatId(),
                game.isPositionsEnabled(),
                game.getLevelId(),
                venue,
                false,
                game.getRepeat() == Repeat.once
                        ? InviteMessages.whenOf(start.toLocalDate(), today)
                        : InviteMessages.weekdayId(start.getDayOfWeek()),
                game.getRepeat().name(),
                start.toLocalTime().format(DateTimeFormatter.ofPattern("HH:mm")),
                List.of(),
                List.of(),
                filled,
                link);
    }
}
