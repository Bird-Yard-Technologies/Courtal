package app.courtal.game;

import app.courtal.api.StatsApi;
import app.courtal.api.model.BadgesListDto;
import app.courtal.api.model.HistoryPageDto;
import app.courtal.api.model.MyStatsDto;
import app.courtal.auth.CurrentUser;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** {@code /api/v1/me/stats} and {@code /api/v1/me/history}: the Profile tab's numbers and past games. */
@RestController
class StatsController implements StatsApi {

    private final PlayerHistory history;
    private final Badges badges;

    StatsController(PlayerHistory history, Badges badges) {
        this.history = history;
        this.badges = badges;
    }

    @Override
    public ResponseEntity<BadgesListDto> listMyBadges() {
        return ResponseEntity.ok(badges.list(CurrentUser.id()));
    }

    @Override
    public ResponseEntity<MyStatsDto> getMyStats() {
        return ResponseEntity.ok(history.stats(CurrentUser.id()));
    }

    @Override
    public ResponseEntity<HistoryPageDto> listMyHistory(String cursor, Integer limit) {
        return ResponseEntity.ok(history.history(CurrentUser.id(), cursor, limit));
    }
}
