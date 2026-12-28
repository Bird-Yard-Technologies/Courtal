package app.courtal.group;

import java.util.List;
import java.util.UUID;

/** What happened in a group, published after the change so notifications can follow once it is committed. */
public final class GroupEvents {

    private GroupEvents() {}

    /** Someone asked to join through the group's link, with {@code linkJoin: approval}. */
    public record JoinRequested(UUID groupId, UUID organiserId, UUID userId) {}

    /** The organiser accepted a request to join. */
    public record RequestAccepted(UUID groupId, UUID userId, UUID by) {}

    /** The organiser invited someone they played with. */
    public record Invited(UUID groupId, UUID userId, UUID by) {}

    /** The organiser changed the sign-up settings: they apply to the games whose sign-up has not opened yet. */
    public record SignUpSettingsChanged(UUID groupId) {}

    /** The group is about to be deleted, in this transaction; its games stay, without a sign-up (COURTAL-402). */
    public record Deleting(UUID groupId, String name) {}

    /** The group is gone; {@code members} are the others who were in it (COURTAL-417). */
    public record Deleted(UUID groupId, String name, List<UUID> members) {}
}
