package app.courtal.feed;

import app.courtal.api.FeedApi;
import app.courtal.api.model.FeedItemDto;
import app.courtal.api.model.FeedPageDto;
import app.courtal.api.model.OpenGamesPageDto;
import app.courtal.auth.CurrentUser;
import app.courtal.match.ProfileMatches;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** The Home feed: achievements with cheers, and open games that match my profile. */
@RestController
class FeedController implements FeedApi {

    private final Feed feed;
    private final ProfileMatches matches;

    FeedController(Feed feed, ProfileMatches matches) {
        this.feed = feed;
        this.matches = matches;
    }

    @Override
    public ResponseEntity<FeedPageDto> listFeed(String sportId, String cursor, Integer limit) {
        return ResponseEntity.ok(feed.list(CurrentUser.id(), sportId, cursor, limit));
    }

    @Override
    public ResponseEntity<OpenGamesPageDto> listFeedGames(String cursor, Integer limit) {
        return ResponseEntity.ok(matches.list(CurrentUser.id(), cursor, limit));
    }

    @Override
    public ResponseEntity<FeedItemDto> cheerFeedItem(UUID itemId) {
        return ResponseEntity.ok(feed.cheer(CurrentUser.id(), itemId));
    }

    @Override
    public ResponseEntity<FeedItemDto> uncheerFeedItem(UUID itemId) {
        return ResponseEntity.ok(feed.uncheer(CurrentUser.id(), itemId));
    }
}
