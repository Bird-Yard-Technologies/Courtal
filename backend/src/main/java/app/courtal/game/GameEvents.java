package app.courtal.game;

import java.util.Map;
import java.util.UUID;

/** Published after a game changes, for notifications (E9) and the group chat (E5) to listen to. */
public final class GameEvents {

    private GameEvents() {}

    public record GameEdited(UUID gameId, UUID changedBy, Map<String, Map<String, Object>> changes) {}

    public record GameCancelled(UUID gameId, UUID cancelledBy) {}
}
