package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;
import tools.jackson.databind.JsonNode;

/**
 * Last names, emails and phone numbers of other players never appear in any response: first in the contract, schema
 * by schema, then in what the game endpoints actually return.
 */
class PrivacyTest extends GameTestSupport {

    private static final Pattern CONTACT = Pattern.compile("(?i).*(email|phone|lastname|last_name).*");

    /** The signed-in user's own account: the only place their email and last name belong. */
    private static final Set<String> OWN_ACCOUNT = Set.of("Me");

    /** Places, not people: a venue's booking phone is public business information. */
    private static final Map<String, Set<String>> PUBLIC_BUSINESS_DETAILS = Map.of("VenueDetail", Set.of("phone"));

    /** Switches, not addresses: "email" in the notification settings says whether that channel is on. */
    private static final Map<String, Set<String>> CHANNEL_SWITCHES = Map.of("NotificationSetting", Set.of("email"));

    /**
     * The venue calendar (decision D31): customers are not players, and only their own venue's admins get a booking.
     * The same customers are in its list of whom to call (COURTAL-281; ManagementBookingsTest checks no other venue
     * reads it). So are its members, known by their phone (COURTAL-298; ManagementMembersTest checks nobody else reads them).
     * The admins' emails are in the Courtal team's list only.
     */
    private static final Map<String, Set<String>> VENUE_CALENDAR = Map.of(
            "CourtBooking", Set.of("customerPhone"),
            "PlayerToCall", Set.of("customerPhone"),
            "CourtMember", Set.of("phone"),
            "VenueAdmin", Set.of("email"));

    @Test
    @SuppressWarnings("unchecked")
    void noResponseSchemaCarriesContactDetailsOfOthers() throws Exception {
        Map<String, Object> spec;
        try (Reader r = Files.newBufferedReader(Path.of("../api/openapi.yaml"), StandardCharsets.UTF_8)) {
            spec = new Yaml().load(r);
        }
        Map<String, Object> schemas =
                (Map<String, Object>) ((Map<String, Object>) spec.get("components")).get("schemas");
        Map<String, Object> responses =
                (Map<String, Object>) ((Map<String, Object>) spec.get("components")).get("responses");

        // Every schema a response can contain, following $ref, properties, items and oneOf.
        Deque<Object> todo = new ArrayDeque<>();
        ((Map<String, Object>) spec.get("paths"))
                .values()
                .forEach(path -> ((Map<String, Object>) path).values().forEach(op -> {
                    if (op instanceof Map<?, ?> m && m.get("responses") instanceof Map<?, ?> rs) {
                        todo.addAll(rs.values());
                    }
                }));
        Set<String> reached = new LinkedHashSet<>();
        while (!todo.isEmpty()) {
            Object node = todo.pop();
            if (node instanceof Map<?, ?> m) {
                if (m.get("$ref") instanceof String ref) {
                    String name = ref.substring(ref.lastIndexOf('/') + 1);
                    if (ref.contains("/responses/")) {
                        todo.push(responses.get(name));
                    } else if (ref.contains("/schemas/") && reached.add(name) && !OWN_ACCOUNT.contains(name)) {
                        todo.push(schemas.get(name));
                    }
                }
                m.values().stream().filter(Objects::nonNull).forEach(todo::push);
            } else if (node instanceof List<?> l) {
                l.stream().filter(Objects::nonNull).forEach(todo::push);
            }
        }
        assertThat(reached).contains("GameDetail", "PlayerSummary", "OpenGame", "MyGame", "PlayerProfile", "Me");

        for (String name : reached) {
            if (OWN_ACCOUNT.contains(name)) {
                continue;
            }
            Map<String, Object> schema = (Map<String, Object>) schemas.get(name);
            if (schema.get("properties") instanceof Map<?, ?> props) {
                for (Object property : props.keySet()) {
                    if (PUBLIC_BUSINESS_DETAILS.getOrDefault(name, Set.of()).contains(property.toString())) {
                        continue;
                    }
                    if (VENUE_CALENDAR.getOrDefault(name, Set.of()).contains(property.toString())) {
                        continue;
                    }
                    if (CHANNEL_SWITCHES.getOrDefault(name, Set.of()).contains(property.toString())) {
                        // Only while it stays a yes or no: an email address here would fail.
                        assertThat(((Map<String, Object>) props.get(property)).get("type"))
                                .as("%s.%s", name, property)
                                .isEqualTo("boolean");
                        continue;
                    }
                    assertThat(property.toString()).as("%s.%s", name, property).doesNotMatch(CONTACT);
                }
            }
        }
    }

    @Test
    void theGameEndpointsNeverReturnAnotherPlayersContactDetails() throws Exception {
        Person andrei = person("andrei", "en");
        Person mara = person("mara", "ro");
        Person ioana = person("ioana", "en");
        ok(call(mara.token(), "PATCH", "/api/v1/me", json.createObjectNode().put("lastName", "Popescu")));
        ok(call(andrei.token(), "PATCH", "/api/v1/me", json.createObjectNode().put("lastName", "Ionescu")));

        JsonNode open = create(andrei, football(tomorrow, "19:00", true, "def", "fwd"));
        JsonNode friends = create(andrei, football(tomorrow, "20:00", false));
        ok(joinByLink(mara, friends, "mid"));
        ok(ask(mara, open, "fwd"));
        JsonNode past = create(andrei, football(tomorrow, "08:00", false));
        ok(joinByLink(ioana, past, "def"));
        ok(joinByLink(mara, past, "fwd"));
        moveToThePast(past);

        List<String> seenByAndrei = List.of(
                ok(detail(andrei, open)).toString(),
                ok(detail(andrei, friends)).toString(),
                ok(call(
                                andrei.token(),
                                "GET",
                                "/api/v1/games/" + friends.get("id").asString(),
                                null))
                        .toString(),
                ok(call(andrei.token(), "GET", "/api/v1/me/games?role=organised", null))
                        .toString(),
                ok(call(andrei.token(), "GET", "/api/v1/players/" + mara.id() + "?sportId=football", null))
                        .toString(),
                ok(call(andrei.token(), "GET", "/api/v1/me/played-with", null)).toString(),
                ok(get("/api/v1/public/invites/" + friends.get("code").asString()))
                        .toString());
        for (String body : seenByAndrei) {
            assertThat(body).doesNotContain("Popescu").doesNotContain("mara@example.com");
        }

        List<String> seenByIoana = List.of(
                ok(detail(ioana, open)).toString(),
                ok(call(ioana.token(), "GET", "/api/v1/open-games", null)).toString(),
                ok(call(ioana.token(), "GET", "/api/v1/me/games?role=joined&when=past", null))
                        .toString(),
                ok(call(ioana.token(), "GET", "/api/v1/players/" + andrei.id() + "?sportId=football", null))
                        .toString());
        for (String body : seenByIoana) {
            assertThat(body)
                    .contains("Andrei")
                    .doesNotContain("Ionescu")
                    .doesNotContain("andrei@example.com")
                    .doesNotContain("Popescu")
                    .doesNotContain("mara@example.com");
        }
    }
}
