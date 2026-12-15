package app.courtal.notification;

import app.courtal.api.model.NotificationSettingDto;
import app.courtal.api.model.NotificationSettingsDto;
import app.courtal.api.model.NotificationTypeDto;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Which notification types reach someone by email and push (COURTAL-79). Only changed types are stored; the rest use
 * {@link #defaults}.
 */
@Service
class NotificationSettings {

    record Channels(boolean email, boolean push) {}

    private final NamedParameterJdbcTemplate jdbc;
    private final PushSender push;

    NotificationSettings(NamedParameterJdbcTemplate jdbc, PushSender push) {
        this.jdbc = jdbc;
        this.push = push;
    }

    /** The story's defaults: chat messages by push only, everything else by email and push. */
    static Channels defaults(NotificationType type) {
        return type == NotificationType.chat_message ? new Channels(false, true) : new Channels(true, true);
    }

    Channels of(UUID userId, NotificationType type) {
        List<Channels> found = jdbc.query(
                "SELECT email, push FROM notification_settings WHERE user_id = :user AND type = :type",
                Map.of("user", userId, "type", type.name()),
                (rs, i) -> new Channels(rs.getBoolean("email"), rs.getBoolean("push")));
        return found.isEmpty() ? defaults(type) : found.getFirst();
    }

    @Transactional(readOnly = true)
    public NotificationSettingsDto get(UUID userId) {
        Map<NotificationType, Channels> all = new EnumMap<>(NotificationType.class);
        for (NotificationType t : NotificationType.values()) {
            all.put(t, defaults(t));
        }
        jdbc.query(
                "SELECT type, email, push FROM notification_settings WHERE user_id = :user",
                Map.of("user", userId),
                rs -> {
                    // The contract lists types this backend does not send yet (the sign-up ones); a choice saved
                    // for one is kept for later, but not listed.
                    Optional<NotificationType> type = known(rs.getString("type"));
                    if (type.isPresent()) {
                        all.put(type.get(), new Channels(rs.getBoolean("email"), rs.getBoolean("push")));
                    }
                });
        List<NotificationSettingDto> items = all.entrySet().stream()
                .map(e -> new NotificationSettingDto(
                        NotificationTypeDto.fromValue(e.getKey().name()),
                        e.getValue().email(),
                        e.getValue().push()))
                .toList();
        return new NotificationSettingsDto(items, push.publicKey());
    }

    private static Optional<NotificationType> known(String type) {
        return Arrays.stream(NotificationType.values())
                .filter(t -> t.name().equals(type))
                .findFirst();
    }

    @Transactional
    public NotificationSettingsDto update(UUID userId, List<NotificationSettingDto> changes) {
        for (NotificationSettingDto c : changes) {
            jdbc.update(
                    """
                    INSERT INTO notification_settings (user_id, type, email, push) VALUES (:user, :type, :email, :push)
                    ON CONFLICT (user_id, type) DO UPDATE SET email = :email, push = :push
                    """,
                    new MapSqlParameterSource()
                            .addValue("user", userId)
                            .addValue("type", c.getType().getValue())
                            .addValue("email", c.getEmail())
                            .addValue("push", c.getPush()));
        }
        return get(userId);
    }
}
