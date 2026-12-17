package app.courtal.game;

import app.courtal.common.error.ApiException;
import app.courtal.reference.ReferenceData;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * A game's "Add to calendar" file. It is the same event from the invite page and from the game sheet, so adding it
 * from both keeps one event in the calendar.
 */
@Component
public class GameCalendars {

    private final GameRepository games;
    private final InviteService invites;
    private final CalendarFiles files;
    private final GameMapper mapper;
    private final ReferenceData reference;

    GameCalendars(
            GameRepository games,
            InviteService invites,
            CalendarFiles files,
            GameMapper mapper,
            ReferenceData reference) {
        this.games = games;
        this.invites = invites;
        this.files = files;
        this.mapper = mapper;
        this.reference = reference;
    }

    /** A game I organise or have a spot in (COURTAL-202). To anyone else, people waiting included, it does not exist. */
    @Transactional(readOnly = true)
    public Game mine(UUID me, UUID gameId) {
        return games.findWithMembershipsById(gameId)
                .filter(g -> me.equals(g.getOrganiserId())
                        || g.getMemberships().stream()
                                .anyMatch(m -> m.getStatus() == MembershipStatus.accepted && me.equals(m.getUserId())))
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "game-not-found",
                        "Game not found",
                        "This game does not exist or you have no spot in it."));
    }

    /** The file to download, with the title in Romanian or English; 409 {@code time-not-set} without a time. */
    public ResponseEntity<String> file(Game game, boolean ro) {
        if (game.getStartsAt() == null) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "time-not-set",
                    "Time not set yet",
                    "The organiser has not picked the time yet.");
        }
        String venue = game.getVenueId() != null ? reference.venueName(game.getVenueId()) : game.getCustomVenueName();
        String file = files.render(new CalendarFiles.Event(
                game.getId(),
                reference.formatTitle(game.getSportId(), game.getFormatId(), ro),
                game.getStartsAt(),
                game.getEndsAt(),
                venue + ", " + reference.cityName(game.getCityId(), ro),
                mapper.inviteLink(game),
                game.getStatus() == GameStatus.cancelled,
                invites.changeCount(game.getId()),
                game.getUpdatedAt()));
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("text/calendar; charset=utf-8"))
                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"courtal-" + game.getInviteCode() + ".ics\"")
                .body(file);
    }
}
