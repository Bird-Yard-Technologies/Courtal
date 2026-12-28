package app.courtal.group;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.game.GameSeries;
import app.courtal.game.GameTestSupport;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * COURTAL-154: groups (D12, F1). Andrei organises, Mara (Romanian) and Ioana play with him, and Radu is a stranger
 * until a test says otherwise.
 */
class GroupApiTest extends GameTestSupport {

    @Autowired
    GameSeries series;

    Person andrei;
    Person mara;
    Person ioana;
    Person radu;

    @BeforeEach
    void people() throws Exception {
        andrei = person("andrei", "en");
        mara = person("mara", "ro");
        ioana = person("ioana", "en");
        radu = person("radu", "ro");
    }

    // ---------------------------------------------------------------- helpers

    ObjectNode groupInput(String name, String sportId) {
        return json.createObjectNode().put("name", name).put("sportId", sportId).put("cityId", "cluj");
    }

    ObjectNode signUp(String rule, Integer subgroups, String opens, String closes, String late) {
        ObjectNode s = json.createObjectNode().put("rule", rule).put("lastAfterLateCancel", false);
        if (subgroups != null) {
            s.put("subgroupCount", subgroups);
        }
        time(s, "opensAt", opens);
        time(s, "closesAt", closes);
        time(s, "lateAfter", late);
        return s.put("waveMinutes", 60).put("lastWave", "nobody");
    }

    /** {@code "1 20:00"} is the day before at 20:00. */
    private static void time(ObjectNode s, String field, String daysAndTime) {
        String[] parts = daysAndTime.split(" ");
        s.putObject(field).put("daysBefore", Integer.parseInt(parts[0])).put("time", parts[1]);
    }

    JsonNode newGroup(Person who, ObjectNode body) throws Exception {
        HttpResponse<String> r = call(who.token(), "POST", "/api/v1/groups", body);
        assertThat(r.statusCode()).as(r.body()).isEqualTo(201);
        return json.readTree(r.body());
    }

    static String id(JsonNode node) {
        return node.get("id").asString();
    }

    HttpResponse<String> group(Person who, JsonNode group) throws Exception {
        return call(who.token(), "GET", "/api/v1/groups/" + id(group), null);
    }

    HttpResponse<String> members(Person who, JsonNode group) throws Exception {
        return call(who.token(), "GET", "/api/v1/groups/" + id(group) + "/members", null);
    }

    HttpResponse<String> page(Person who, String code) throws Exception {
        return who == null
                ? get("/api/v1/public/group-invites/" + code)
                : call(who.token(), "GET", "/api/v1/public/group-invites/" + code, null);
    }

    HttpResponse<String> join(Person who, JsonNode group) throws Exception {
        return call(
                who.token(),
                "POST",
                "/api/v1/group-invites/" + group.get("code").asString() + "/join",
                null);
    }

    HttpResponse<String> answer(Person who, JsonNode group, String memberId, String action) throws Exception {
        return call(who.token(), "POST", "/api/v1/groups/" + id(group) + "/members/" + memberId + "/" + action, null);
    }

    HttpResponse<String> invite(Person who, JsonNode group, Person invited) throws Exception {
        return call(
                who.token(),
                "POST",
                "/api/v1/groups/" + id(group) + "/invitations",
                json.createObjectNode().put("userId", invited.id().toString()));
    }

    HttpResponse<String> leaveGroup(Person who, JsonNode group) throws Exception {
        return call(who.token(), "DELETE", "/api/v1/groups/" + id(group) + "/my-membership", null);
    }

    HttpResponse<String> mine(Person who) throws Exception {
        return call(who.token(), "GET", "/api/v1/me/groups", null);
    }

    /** The membership id of this person among the members or the requests. */
    static String memberIdOf(JsonNode list, Person who) {
        for (JsonNode m : list) {
            if (m.get("userId").asString().equals(who.id().toString())) {
                return m.get("memberId").asString();
            }
        }
        throw new AssertionError(who + " is not in " + list);
    }

    static List<String> firstNames(JsonNode list) {
        List<String> names = new ArrayList<>();
        list.forEach(m -> names.add(m.get("firstName").asString()));
        return names;
    }

    /** The organiser and these people played a football game together yesterday-ish: "people you played with". */
    void playedTogether(Person organiser, Person... others) throws Exception {
        JsonNode game = create(organiser, football(tomorrow, "19:00", false));
        String[] positions = {"def", "fwd", "mid", "fwd", "def"};
        for (int i = 0; i < others.length; i++) {
            ok(joinByLink(others[i], game, positions[i]));
        }
        moveToThePast(game);
    }

    void assertField(HttpResponse<String> r, String field) {
        assertProblem(r, 400, "validation");
        List<String> fields = new ArrayList<>();
        json.readTree(r.body())
                .get("errors")
                .forEach(e -> fields.add(e.get("field").asString()));
        assertThat(fields).as(r.body()).contains(field);
    }

    List<String> texts(Person who) throws Exception {
        List<String> texts = new ArrayList<>();
        ok(call(who.token(), "GET", "/api/v1/me/notifications", null))
                .get("items")
                .forEach(n -> texts.add(
                        n.get("type").asString() + ": " + n.get("text").asString()));
        return texts;
    }

    JsonNode latestNotification(Person who) throws Exception {
        return ok(call(who.token(), "GET", "/api/v1/me/notifications", null))
                .get("items")
                .get(0);
    }

    // ---------------------------------------------------------------- creating

    @Test
    void creatingAGroupTakesTheDefaults() throws Exception {
        JsonNode g = newGroup(andrei, groupInput("  Volei miercuri ", "volleyball"));

        assertThat(g.get("name").asString()).isEqualTo("Volei miercuri");
        assertThat(g.get("sportId").asString()).isEqualTo("volleyball");
        assertThat(g.get("cityId").asString()).isEqualTo("cluj");
        assertThat(g.get("organiserFirstName").asString()).isEqualTo("Andrei");
        assertThat(g.get("memberCount").asInt()).isEqualTo(1);
        assertThat(g.get("myRole").asString()).isEqualTo("organiser");
        assertThat(g.get("linkJoin").asString()).isEqualTo("approval");
        assertThat(g.get("waitingRequests").asInt()).isZero();
        assertThat(g.get("nextGame").isNull()).isTrue();
        assertThat(g.get("code").asString()).matches("[A-HJ-KM-NP-Z2-9]{6}");
        assertThat(g.get("inviteLink").asString())
                .endsWith("/j/" + g.get("code").asString());

        JsonNode s = g.get("signUp");
        assertThat(s.get("rule").asString()).isEqualTo("first_come");
        assertThat(s.get("lastAfterLateCancel").asBoolean()).isFalse();
        assertThat(s.hasNonNull("subgroupCount")).isFalse();
        assertThat(s.get("opensAt").toString()).isEqualTo("{\"daysBefore\":2,\"time\":\"18:00\"}");
        assertThat(s.get("closesAt").toString()).isEqualTo("{\"daysBefore\":1,\"time\":\"20:00\"}");
        assertThat(s.get("lateAfter").toString()).isEqualTo("{\"daysBefore\":1,\"time\":\"22:00\"}");
        assertThat(s.get("waveMinutes").asInt()).isEqualTo(60);
        assertThat(s.get("lastWave").asString()).isEqualTo("nobody");
        assertThat(s.hasNonNull("lastWaveGroupId")).isFalse();

        assertThat(ok(group(andrei, g)).toString()).isEqualTo(g.toString());
        JsonNode list = ok(members(andrei, g));
        assertThat(firstNames(list.get("members"))).containsExactly("Andrei");
        assertThat(list.get("members").get(0).get("organiser").asBoolean()).isTrue();
        assertThat(list.get("requests")).isEmpty();
    }

    @Test
    void theSignUpSettingsAreStoredAsSent() throws Exception {
        JsonNode football = newGroup(andrei, groupInput("Fotbal joi", "football"));
        ObjectNode in = groupInput("Fotbal duminica", "football").put("linkJoin", "instant");
        ObjectNode s = signUp("rotation", 3, "2 12:00", "0 12:00", "0 16:00")
                .put("lastAfterLateCancel", true)
                .put("waveMinutes", 30)
                .put("lastWave", "other_group")
                .put("lastWaveGroupId", id(football));
        in.set("signUp", s);

        JsonNode g = newGroup(andrei, in);
        assertThat(g.get("linkJoin").asString()).isEqualTo("instant");
        assertThat(g.get("signUp").get("rule").asString()).isEqualTo("rotation");
        assertThat(g.get("signUp").get("subgroupCount").asInt()).isEqualTo(3);
        assertThat(g.get("signUp").get("lastAfterLateCancel").asBoolean()).isTrue();
        assertThat(g.get("signUp").get("closesAt").toString()).isEqualTo("{\"daysBefore\":0,\"time\":\"12:00\"}");
        assertThat(g.get("signUp").get("waveMinutes").asInt()).isEqualTo(30);
        assertThat(g.get("signUp").get("lastWaveGroupId").asString()).isEqualTo(id(football));
    }

    @Test
    void creatingAGroupIsValidated() throws Exception {
        assertField(call(andrei.token(), "POST", "/api/v1/groups", groupInput("   ", "volleyball")), "name");
        assertField(
                call(andrei.token(), "POST", "/api/v1/groups", groupInput("Volei 0722 123 456", "volleyball")), "name");
        assertProblem(
                call(andrei.token(), "POST", "/api/v1/groups", groupInput("x".repeat(61), "volleyball")),
                400,
                "validation");
        assertField(call(andrei.token(), "POST", "/api/v1/groups", groupInput("Golf", "golf")), "sportId");
        assertField(
                call(
                        andrei.token(),
                        "POST",
                        "/api/v1/groups",
                        groupInput("Volei", "volleyball").put("cityId", "x")),
                "cityId");

        ObjectNode in = groupInput("Volei", "volleyball");
        in.set("signUp", signUp("rotation", null, "2 18:00", "1 20:00", "1 22:00"));
        assertField(call(andrei.token(), "POST", "/api/v1/groups", in), "signUp.subgroupCount");
        in.set("signUp", signUp("first_come", 2, "2 18:00", "1 20:00", "1 22:00"));
        assertField(call(andrei.token(), "POST", "/api/v1/groups", in), "signUp.subgroupCount");

        // The times in order: opens, then closes, then late.
        in.set("signUp", signUp("first_come", null, "1 20:00", "1 20:00", "1 22:00"));
        assertField(call(andrei.token(), "POST", "/api/v1/groups", in), "signUp.closesAt");
        in.set("signUp", signUp("first_come", null, "2 18:00", "0 10:00", "1 22:00"));
        assertField(call(andrei.token(), "POST", "/api/v1/groups", in), "signUp.lateAfter");

        // At most 2 days before, on the hour or half hour.
        in.set("signUp", signUp("first_come", null, "3 18:00", "1 20:00", "1 22:00"));
        assertProblem(call(andrei.token(), "POST", "/api/v1/groups", in), 400, "validation");
        in.set("signUp", signUp("first_come", null, "2 18:15", "1 20:00", "1 22:00"));
        assertProblem(call(andrei.token(), "POST", "/api/v1/groups", in), 400, "validation");

        // The last wave's group: another of mine, of the same sport.
        JsonNode football = newGroup(andrei, groupInput("Fotbal", "football"));
        JsonNode marasVolleyball = newGroup(mara, groupInput("Volei Mara", "volleyball"));
        ObjectNode other =
                signUp("first_come", null, "2 18:00", "1 20:00", "1 22:00").put("lastWave", "other_group");
        in.set("signUp", other);
        assertField(call(andrei.token(), "POST", "/api/v1/groups", in), "signUp.lastWaveGroupId");
        other.put("lastWaveGroupId", id(football));
        assertField(call(andrei.token(), "POST", "/api/v1/groups", in), "signUp.lastWaveGroupId");
        other.put("lastWaveGroupId", id(marasVolleyball));
        assertField(call(andrei.token(), "POST", "/api/v1/groups", in), "signUp.lastWaveGroupId");

        assertThat(ok(mine(andrei))).hasSize(1);
    }

    // ---------------------------------------------------------------- the group's link

    @Test
    void joiningByLinkWithApproval() throws Exception {
        JsonNode g = newGroup(andrei, groupInput("Volei miercuri", "volleyball"));
        String code = g.get("code").asString();

        // Anyone with the link sees the group's name, never its members.
        JsonNode open = ok(page(null, code.toLowerCase()));
        assertThat(open.get("groupId").asString()).isEqualTo(id(g));
        assertThat(open.get("name").asString()).isEqualTo("Volei miercuri");
        assertThat(open.get("organiserFirstName").asString()).isEqualTo("Andrei");
        assertThat(open.get("linkJoin").asString()).isEqualTo("approval");
        assertThat(open.get("myStatus").isNull()).isTrue();
        assertThat(open.toString()).doesNotContain("member");
        assertThat(ok(page(andrei, code)).get("myStatus").asString()).isEqualTo("organiser");
        assertProblem(page(null, "ZZZZZZ"), 404, "group-invite-not-found");

        // Joining needs an account.
        assertProblem(
                send(HttpRequest.newBuilder(url("/api/v1/group-invites/" + code + "/join"))
                        .header("Courtal-Session", "body")
                        .POST(HttpRequest.BodyPublishers.noBody())
                        .build()),
                401,
                "unauthorized");

        JsonNode asked = ok(join(mara, g));
        assertThat(asked.get("groupId").asString()).isEqualTo(id(g));
        assertThat(asked.get("status").asString()).isEqualTo("requested");
        assertThat(ok(page(mara, code)).get("myStatus").asString()).isEqualTo("requested");
        assertProblem(join(mara, g), 409, "already-member");
        assertProblem(group(mara, g), 404, "group-not-found");
        assertProblem(members(mara, g), 404, "group-not-found");
        assertThat(ok(mine(mara))).isEmpty();
        ok(join(ioana, g));

        JsonNode list = ok(members(andrei, g));
        assertThat(firstNames(list.get("members"))).containsExactly("Andrei");
        assertThat(firstNames(list.get("requests"))).containsExactly("Mara", "Ioana");
        assertThat(ok(group(andrei, g)).get("waitingRequests").asInt()).isEqualTo(2);
        assertThat(ok(mine(andrei)).get(0).get("waitingRequests").asInt()).isEqualTo(2);
        String marasRequest = memberIdOf(list.get("requests"), mara);
        String ioanasRequest = memberIdOf(list.get("requests"), ioana);

        // Only the organiser answers.
        assertProblem(answer(radu, g, marasRequest, "accept"), 404, "group-not-found");

        JsonNode accepted = ok(answer(andrei, g, marasRequest, "accept"));
        assertThat(firstNames(accepted.get("members"))).containsExactly("Andrei", "Mara");
        assertThat(firstNames(accepted.get("requests"))).containsExactly("Ioana");
        assertProblem(answer(andrei, g, marasRequest, "accept"), 409, "not-a-request");
        assertProblem(answer(andrei, g, UUID.randomUUID().toString(), "accept"), 404, "member-not-found");
        assertProblem(answer(mara, g, ioanasRequest, "accept"), 403, "forbidden");

        JsonNode asMara = ok(group(mara, g));
        assertThat(asMara.get("myRole").asString()).isEqualTo("member");
        assertThat(asMara.get("memberCount").asInt()).isEqualTo(2);
        assertThat(asMara.get("code").isNull()).isTrue();
        assertThat(asMara.get("inviteLink").isNull()).isTrue();
        assertThat(asMara.get("waitingRequests").asInt()).isZero();
        assertThat(ok(members(mara, g)).get("requests").isNull()).isTrue();
        assertThat(ok(mine(mara)).get(0).get("myRole").asString()).isEqualTo("member");
        assertThat(ok(page(mara, code)).get("myStatus").asString()).isEqualTo("member");

        // A declined request cannot ask again; the link's page says so.
        JsonNode declined = ok(answer(andrei, g, ioanasRequest, "decline"));
        assertThat(declined.get("requests")).isEmpty();
        assertProblem(join(ioana, g), 409, "request-declined");
        assertThat(ok(page(ioana, code)).get("myStatus").asString()).isEqualTo("declined");
        assertProblem(group(ioana, g), 404, "group-not-found");
        assertProblem(answer(andrei, g, ioanasRequest, "decline"), 409, "not-a-request");
    }

    @Test
    void joiningByLinkStraightAway() throws Exception {
        JsonNode g = newGroup(andrei, groupInput("Fotbal joi", "football").put("linkJoin", "instant"));
        assertThat(ok(page(null, g.get("code").asString())).get("linkJoin").asString())
                .isEqualTo("instant");

        JsonNode in = ok(join(mara, g));
        assertThat(in.get("status").asString()).isEqualTo("member");
        assertProblem(join(mara, g), 409, "already-member");
        assertProblem(join(andrei, g), 409, "already-member");

        assertThat(ok(group(mara, g)).get("myRole").asString()).isEqualTo("member");
        JsonNode list = ok(members(andrei, g));
        assertThat(firstNames(list.get("members"))).containsExactly("Andrei", "Mara");
        assertThat(list.get("requests")).isEmpty();
        assertThat(texts(andrei)).as("joining straight away asks nobody").isEmpty();
    }

    // ---------------------------------------------------------------- invitations

    @Test
    void addingFromPeopleYouPlayedWith() throws Exception {
        playedTogether(andrei, mara, ioana);
        JsonNode g = newGroup(andrei, groupInput("Fotbal joi", "football"));

        assertField(invite(andrei, g, radu), "userId");
        assertField(invite(andrei, g, andrei), "userId");

        ok(invite(andrei, g, mara));
        assertProblem(invite(andrei, g, mara), 409, "already-member");
        JsonNode invited = ok(group(mara, g));
        assertThat(invited.get("myRole").asString()).isEqualTo("invited");
        assertThat(invited.get("memberCount").asInt()).isEqualTo(1);
        assertThat(invited.get("code").isNull()).isTrue();
        assertProblem(members(mara, g), 404, "group-not-found");
        assertThat(ok(mine(mara))).as("invitations are not listed").isEmpty();
        assertThat(ok(page(mara, g.get("code").asString())).get("myStatus").asString())
                .isEqualTo("invited");
        assertProblem(invite(mara, g, ioana), 403, "forbidden");
        assertThat(firstNames(ok(members(andrei, g)).get("members"))).containsExactly("Andrei");

        // Mara accepts, whatever the link join choice.
        JsonNode accepted = ok(call(mara.token(), "POST", "/api/v1/groups/" + id(g) + "/invitation/accept", null));
        assertThat(accepted.get("myRole").asString()).isEqualTo("member");
        assertThat(accepted.get("memberCount").asInt()).isEqualTo(2);
        assertProblem(
                call(mara.token(), "POST", "/api/v1/groups/" + id(g) + "/invitation/accept", null),
                404,
                "invitation-not-found");
        assertThat(firstNames(ok(members(andrei, g)).get("members"))).containsExactly("Andrei", "Mara");

        // Ioana declines: the group no longer exists for her, and the organiser is not told.
        ok(invite(andrei, g, ioana));
        assertThat(call(ioana.token(), "POST", "/api/v1/groups/" + id(g) + "/invitation/decline", null)
                        .statusCode())
                .isEqualTo(204);
        assertProblem(group(ioana, g), 404, "group-not-found");
        assertProblem(
                call(ioana.token(), "POST", "/api/v1/groups/" + id(g) + "/invitation/decline", null),
                404,
                "invitation-not-found");
        assertThat(texts(andrei)).noneMatch(t -> t.startsWith("group_"));

        // Someone with an invitation waiting who opens the link is in at once, even with approval.
        ok(invite(andrei, g, ioana));
        assertThat(ok(join(ioana, g)).get("status").asString()).isEqualTo("member");
        assertThat(ok(group(andrei, g)).get("memberCount").asInt()).isEqualTo(3);
    }

    // ---------------------------------------------------------------- blocks

    @Test
    void blockedPeopleCannotFindTheLinkOrBeInvited() throws Exception {
        playedTogether(andrei, mara, ioana);
        JsonNode g = newGroup(andrei, groupInput("Fotbal joi", "football"));
        String code = g.get("code").asString();

        // Mara blocked Andrei: inviting her looks like inviting a stranger.
        ok(call(mara.token(), "PUT", "/api/v1/me/blocks/" + andrei.id(), null));
        assertField(invite(andrei, g, mara), "userId");
        assertProblem(page(mara, code), 404, "group-invite-not-found");
        assertProblem(join(mara, g), 404, "group-invite-not-found");

        // Andrei blocked Ioana: the link does not exist for her either.
        ok(call(andrei.token(), "PUT", "/api/v1/me/blocks/" + ioana.id(), null));
        assertField(invite(andrei, g, ioana), "userId");
        assertProblem(page(ioana, code), 404, "group-invite-not-found");
        assertProblem(join(ioana, g), 404, "group-invite-not-found");

        // Everyone else still sees it, signed in or out.
        ok(page(null, code));
        ok(page(radu, code));
        assertThat(ok(join(radu, g)).get("status").asString()).isEqualTo("requested");
        assertThat(firstNames(ok(members(andrei, g)).get("requests"))).containsExactly("Radu");

        // Radu blocks Andrei while the request waits: it is taken back (COURTAL-384).
        ok(call(radu.token(), "PUT", "/api/v1/me/blocks/" + andrei.id(), null));
        assertThat(ok(members(andrei, g)).get("requests")).isEmpty();
    }

    // ---------------------------------------------------------------- leaving and removing

    @Test
    void leavingAndRemoving() throws Exception {
        JsonNode g = newGroup(andrei, groupInput("Fotbal joi", "football").put("linkJoin", "instant"));
        ok(join(mara, g));
        ok(join(ioana, g));

        assertProblem(leaveGroup(andrei, g), 409, "organiser-cannot-leave");
        assertProblem(leaveGroup(radu, g), 404, "group-not-found");

        // Mara leaves, and can come back through the link.
        assertThat(leaveGroup(mara, g).statusCode()).isEqualTo(204);
        assertProblem(group(mara, g), 404, "group-not-found");
        assertProblem(leaveGroup(mara, g), 404, "group-not-found");
        assertThat(firstNames(ok(members(andrei, g)).get("members"))).containsExactly("Andrei", "Ioana");
        assertThat(ok(join(mara, g)).get("status").asString()).isEqualTo("member");

        // Andrei removes Ioana: she cannot come back.
        JsonNode list = ok(members(andrei, g));
        String ioanas = memberIdOf(list.get("members"), ioana);
        String andreis = memberIdOf(list.get("members"), andrei);
        assertProblem(
                call(mara.token(), "DELETE", "/api/v1/groups/" + id(g) + "/members/" + ioanas, null), 403, "forbidden");
        assertProblem(
                call(andrei.token(), "DELETE", "/api/v1/groups/" + id(g) + "/members/" + andreis, null),
                409,
                "organiser-cannot-leave");
        assertThat(call(andrei.token(), "DELETE", "/api/v1/groups/" + id(g) + "/members/" + ioanas, null)
                        .statusCode())
                .isEqualTo(204);
        assertProblem(
                call(andrei.token(), "DELETE", "/api/v1/groups/" + id(g) + "/members/" + ioanas, null),
                404,
                "member-not-found");
        assertProblem(group(ioana, g), 404, "group-not-found");
        assertProblem(join(ioana, g), 409, "request-declined");
        assertThat(ok(page(ioana, g.get("code").asString())).get("myStatus").asString())
                .isEqualTo("declined");
        assertThat(firstNames(ok(members(andrei, g)).get("members"))).containsExactly("Andrei", "Mara");

        // With approval, Radu asks and takes his request back.
        ok(call(
                andrei.token(),
                "PATCH",
                "/api/v1/groups/" + id(g),
                json.createObjectNode().put("linkJoin", "approval")));
        assertThat(ok(join(radu, g)).get("status").asString()).isEqualTo("requested");
        assertThat(leaveGroup(radu, g).statusCode()).isEqualTo(204);
        assertThat(ok(members(andrei, g)).get("requests")).isEmpty();
    }

    // ---------------------------------------------------------------- editing

    @Test
    void editingAGroupAndItsSubgroups() throws Exception {
        JsonNode g = newGroup(andrei, groupInput("Volei", "volleyball").put("linkJoin", "instant"));
        ok(join(mara, g));
        ok(join(ioana, g));
        assertProblem(
                call(
                        mara.token(),
                        "PATCH",
                        "/api/v1/groups/" + id(g),
                        json.createObjectNode().put("name", "X")),
                403,
                "forbidden");
        assertProblem(
                call(
                        radu.token(),
                        "PATCH",
                        "/api/v1/groups/" + id(g),
                        json.createObjectNode().put("name", "X")),
                404,
                "group-not-found");

        // Only the fields sent change.
        JsonNode renamed = ok(call(
                andrei.token(),
                "PATCH",
                "/api/v1/groups/" + id(g),
                json.createObjectNode().put("name", "Volei miercuri")));
        assertThat(renamed.get("name").asString()).isEqualTo("Volei miercuri");
        assertThat(renamed.get("linkJoin").asString()).isEqualTo("instant");
        assertThat(renamed.get("signUp").toString()).isEqualTo(g.get("signUp").toString());

        // Subgroups need the rotation rule.
        JsonNode list = ok(members(andrei, g));
        ObjectNode assign = json.createObjectNode();
        assign.putArray("members")
                .add(json.createObjectNode()
                        .put("memberId", memberIdOf(list.get("members"), mara))
                        .put("subgroup", "b"))
                .add(json.createObjectNode()
                        .put("memberId", memberIdOf(list.get("members"), andrei))
                        .put("subgroup", "c"));
        assertField(call(andrei.token(), "PUT", "/api/v1/groups/" + id(g) + "/subgroups", assign), "members");

        ObjectNode rotation = json.createObjectNode();
        rotation.set("signUp", signUp("rotation", 3, "2 18:00", "1 20:00", "1 22:00"));
        assertThat(ok(call(andrei.token(), "PATCH", "/api/v1/groups/" + id(g), rotation))
                        .get("signUp")
                        .get("subgroupCount")
                        .asInt())
                .isEqualTo(3);
        JsonNode placed = ok(call(andrei.token(), "PUT", "/api/v1/groups/" + id(g) + "/subgroups", assign));
        assertThat(placed.get("members").get(0).get("subgroup").asString()).isEqualTo("c");
        assertThat(placed.get("members").get(1).get("firstName").asString()).isEqualTo("Ioana");
        assertThat(placed.get("members").get(1).get("subgroup").isNull()).isTrue();
        assertThat(placed.get("members").get(2).get("subgroup").asString()).isEqualTo("b");
        assertThat(ok(members(mara, g)).get("members").get(2).get("subgroup").asString())
                .isEqualTo("b");

        // A subgroup the group does not have, and someone outside it, are refused.
        ObjectNode wrong = json.createObjectNode();
        wrong.putArray("members")
                .add(json.createObjectNode()
                        .put("memberId", memberIdOf(list.get("members"), mara))
                        .put("subgroup", "d"));
        assertField(
                call(andrei.token(), "PUT", "/api/v1/groups/" + id(g) + "/subgroups", wrong), "members[0].subgroup");
        ObjectNode stranger = json.createObjectNode();
        stranger.putArray("members")
                .add(json.createObjectNode()
                        .put("memberId", UUID.randomUUID().toString())
                        .put("subgroup", "a"));
        assertField(
                call(andrei.token(), "PUT", "/api/v1/groups/" + id(g) + "/subgroups", stranger), "members[0].memberId");

        // Fewer subgroups take members out of the ones that no longer exist.
        rotation.set("signUp", signUp("rotation", 2, "2 18:00", "1 20:00", "1 22:00"));
        ok(call(andrei.token(), "PATCH", "/api/v1/groups/" + id(g), rotation));
        JsonNode after = ok(members(andrei, g)).get("members");
        assertThat(after.get(0).get("subgroup").isNull()).isTrue();
        assertThat(after.get(2).get("subgroup").asString()).isEqualTo("b");

        // Other rules show no subgroups.
        ObjectNode firstCome = json.createObjectNode();
        firstCome.set("signUp", signUp("first_come", null, "2 18:00", "1 20:00", "1 22:00"));
        ok(call(andrei.token(), "PATCH", "/api/v1/groups/" + id(g), firstCome));
        ok(members(andrei, g))
                .get("members")
                .forEach(m -> assertThat(m.get("subgroup").isNull()).isTrue());

        // The times stay in order, and before the start of the group's repeating games.
        ObjectNode late = json.createObjectNode();
        late.set("signUp", signUp("first_come", null, "1 20:00", "1 18:00", "1 22:00"));
        assertField(call(andrei.token(), "PATCH", "/api/v1/groups/" + id(g), late), "signUp.closesAt");
        create(andrei, volleyballFor(g, "19:00").put("repeat", "weekly"));
        late.set("signUp", signUp("first_come", null, "0 08:00", "0 12:00", "0 19:00"));
        assertField(call(andrei.token(), "PATCH", "/api/v1/groups/" + id(g), late), "signUp.lateAfter");
        late.set("signUp", signUp("first_come", null, "0 08:00", "0 12:00", "0 18:30"));
        ok(call(andrei.token(), "PATCH", "/api/v1/groups/" + id(g), late));
    }

    // ---------------------------------------------------------------- games and series of a group

    /** Volleyball 4v4 tomorrow, for the group. */
    ObjectNode volleyballFor(JsonNode group, String time) {
        ObjectNode game = json.createObjectNode();
        game.put("sportId", "volleyball")
                .put("formatId", "4v4")
                .put("positionsEnabled", false)
                .put("levelId", "int");
        game.put("cityId", "cluj").putNull("venueId").put("customVenueName", "Sala Horea");
        game.put("court", "have").put("day", tomorrow.toString()).put("startTime", time);
        game.putArray("candidateDays");
        game.putArray("timeWindowIds");
        game.put("lengthMinutes", 90).put("repeat", "once").put("openToEveryone", false);
        game.putArray("publicPositionIds");
        game.put("linkJoin", "approval").putNull("organiserPositionId");
        game.putArray("namedPlayers");
        game.put("groupId", id(group));
        return game;
    }

    @Test
    void aGameBelongsToAGroupOfTheSameSportAndOrganiser() throws Exception {
        JsonNode volleyball = newGroup(andrei, groupInput("Volei", "volleyball"));
        JsonNode marasVolleyball = newGroup(mara, groupInput("Volei Mara", "volleyball"));

        ObjectNode footballGame = football(tomorrow, "19:00", false);
        footballGame.put("groupId", id(volleyball));
        assertField(call(andrei.token(), "POST", "/api/v1/games", footballGame), "groupId");
        assertField(call(andrei.token(), "POST", "/api/v1/games", volleyballFor(marasVolleyball, "19:00")), "groupId");
        ObjectNode nowhere = volleyballFor(volleyball, "19:00")
                .put("groupId", UUID.randomUUID().toString());
        assertField(call(andrei.token(), "POST", "/api/v1/games", nowhere), "groupId");

        // Cancelling must become late before the game starts.
        ObjectNode early = groupInput("Volei devreme", "volleyball");
        early.set("signUp", signUp("first_come", null, "0 08:00", "0 12:00", "0 20:00"));
        JsonNode sameDay = newGroup(andrei, early);
        assertField(call(andrei.token(), "POST", "/api/v1/games", volleyballFor(sameDay, "19:00")), "groupId");
        ok(call(andrei.token(), "POST", "/api/v1/games", volleyballFor(sameDay, "20:30")));

        JsonNode game = create(andrei, volleyballFor(volleyball, "19:00"));
        assertThat(game.get("groupId").asString()).isEqualTo(id(volleyball));
        assertThat(ok(detail(andrei, game)).get("groupId").asString()).isEqualTo(id(volleyball));
        JsonNode next = ok(group(andrei, volleyball)).get("nextGame");
        assertThat(next.get("gameId").asString()).isEqualTo(id(game));
        assertThat(next.get("venue").get("name").asString()).isEqualTo("Sala Horea");
    }

    @Test
    void deletingAGroupEndsItsSeriesAndKeepsItsGames() throws Exception {
        JsonNode g = newGroup(andrei, groupInput("Volei", "volleyball").put("linkJoin", "instant"));
        ok(join(mara, g));
        JsonNode game = create(andrei, volleyballFor(g, "19:00").put("repeat", "weekly"));
        String seriesId = game.get("series").get("id").asString();
        assertThat(game.get("series").get("groupId").asString()).isEqualTo(id(g));

        assertProblem(call(mara.token(), "DELETE", "/api/v1/groups/" + id(g), null), 403, "forbidden");
        assertProblem(call(radu.token(), "DELETE", "/api/v1/groups/" + id(g), null), 404, "group-not-found");
        assertThat(call(andrei.token(), "DELETE", "/api/v1/groups/" + id(g), null)
                        .statusCode())
                .isEqualTo(204);

        assertProblem(group(andrei, g), 404, "group-not-found");
        assertProblem(group(mara, g), 404, "group-not-found");
        assertThat(ok(mine(mara))).isEmpty();
        assertThat(aboutGroupVolei(mara)).as("the member is told").isEqualTo(1);
        assertThat(aboutGroupVolei(andrei)).isZero();
        assertProblem(page(null, g.get("code").asString()), 404, "group-invite-not-found");

        JsonNode s = ok(call(andrei.token(), "GET", "/api/v1/series/" + seriesId, null));
        assertThat(s.get("status").asString()).isEqualTo("ended");
        assertThat(s.get("groupId").isNull()).isTrue();
        JsonNode kept = ok(call(andrei.token(), "GET", "/api/v1/games/" + id(game), null));
        assertThat(kept.get("groupId").isNull()).isTrue();
        assertThat(kept.get("status").asString()).isEqualTo("scheduled");

        // The series creates no more games.
        series.createDue(today.plusDays(14));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM games WHERE series_id = ?::uuid", Integer.class, seriesId))
                .isEqualTo(1);
    }

    private int aboutGroupVolei(Person who) {
        return jdbc.queryForObject(
                "SELECT count(*) FROM notifications WHERE user_id = ?::uuid AND type = 'removed_from_game'"
                        + " AND text LIKE '% Volei%'",
                Integer.class, who.id().toString());
    }

    /** COURTAL-417. */
    @Test
    void deletingTheAccountDeletesItsGroupsAndTellsTheMembers() throws Exception {
        JsonNode g = newGroup(andrei, groupInput("Volei", "volleyball").put("linkJoin", "instant"));
        ok(join(mara, g));
        JsonNode game = create(andrei, volleyballFor(g, "19:00"));

        assertThat(call(andrei.token(), "DELETE", "/api/v1/me?confirm=true", null)
                        .statusCode())
                .isEqualTo(204);

        assertThat(ok(mine(mara))).isEmpty();
        assertThat(aboutGroupVolei(mara)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT status FROM games WHERE id = ?::uuid", String.class, id(game)))
                .isEqualTo("cancelled");
    }

    // ---------------------------------------------------------------- my groups

    @Test
    void myGroupsListTheOnesIOrganiseFirst() throws Exception {
        JsonNode marasVolleyball =
                newGroup(mara, groupInput("Alpha volei", "volleyball").put("linkJoin", "instant"));
        newGroup(andrei, groupInput("Zeta fotbal", "football"));
        newGroup(andrei, groupInput("beta tenis", "tennis"));
        ok(join(andrei, marasVolleyball));

        List<String> names = new ArrayList<>();
        List<String> roles = new ArrayList<>();
        ok(mine(andrei)).forEach(g -> {
            names.add(g.get("name").asString());
            roles.add(g.get("myRole").asString());
        });
        assertThat(names).containsExactly("beta tenis", "Zeta fotbal", "Alpha volei");
        assertThat(roles).containsExactly("organiser", "organiser", "member");
        assertThat(ok(mine(andrei)).get(2).get("memberCount").asInt()).isEqualTo(2);
    }

    // ---------------------------------------------------------------- notifications

    @Test
    void notificationsInBothLanguages() throws Exception {
        JsonNode g = newGroup(andrei, groupInput("Volei miercuri", "volleyball"));

        ok(join(mara, g));
        JsonNode request = latestNotification(andrei);
        assertThat(request.get("type").asString()).isEqualTo("group_join_request");
        assertThat(request.get("text").asString()).isEqualTo("Mara asked to join the group Volei miercuri");
        assertThat(request.get("groupId").asString()).isEqualTo(id(g));
        assertThat(request.get("gameId").isNull()).isTrue();
        ok(join(ioana, g));
        assertThat(texts(andrei))
                .containsExactly("group_join_request: 2 people asked to join the group Volei miercuri");

        JsonNode list = ok(members(andrei, g));
        ok(answer(andrei, g, memberIdOf(list.get("requests"), mara), "accept"));
        ok(answer(andrei, g, memberIdOf(list.get("requests"), ioana), "decline"));
        JsonNode accepted = latestNotification(mara);
        assertThat(accepted.get("type").asString()).isEqualTo("group_request_accepted");
        assertThat(accepted.get("text").asString()).isEqualTo("Andrei te-a acceptat în grupul Volei miercuri");
        assertThat(accepted.get("groupId").asString()).isEqualTo(id(g));
        assertThat(texts(ioana)).as("a declined request is not notified").isEmpty();

        playedTogether(andrei, radu);
        ok(invite(andrei, g, radu));
        JsonNode invitation = latestNotification(radu);
        assertThat(invitation.get("type").asString()).isEqualTo("group_invitation");
        assertThat(invitation.get("text").asString()).isEqualTo("Andrei te-a invitat în grupul Volei miercuri");
        assertThat(invitation.get("groupId").asString()).isEqualTo(id(g));

        // The other way round: a Romanian organiser, English players.
        JsonNode fotbal = newGroup(mara, groupInput("Fotbal joi", "football"));
        ok(join(ioana, fotbal));
        assertThat(texts(mara)).first().isEqualTo("group_join_request: Ioana a cerut să intre în grupul Fotbal joi");
        ok(answer(mara, fotbal, memberIdOf(ok(members(mara, fotbal)).get("requests"), ioana), "accept"));
        assertThat(texts(ioana)).containsExactly("group_request_accepted: Mara accepted you in the group Fotbal joi");
        playedTogether(mara, andrei);
        ok(invite(mara, fotbal, andrei));
        assertThat(texts(andrei)).first().isEqualTo("group_invitation: Mara invited you to the group Fotbal joi");

        // Nobody hears about their own action.
        assertThat(texts(mara)).noneMatch(t -> t.startsWith("group_request_accepted") && t.contains("Fotbal joi"));
    }

    // ---------------------------------------------------------------- privacy

    @Test
    void noGroupResponseHasAnotherPersonsContactDetailsOrLocation() throws Exception {
        ok(call(mara.token(), "PATCH", "/api/v1/me", json.createObjectNode().put("lastName", "Popescu")));
        ok(call(andrei.token(), "PATCH", "/api/v1/me", json.createObjectNode().put("lastName", "Ionescu")));
        ok(call(ioana.token(), "PATCH", "/api/v1/me", json.createObjectNode().put("lastName", "Vasilescu")));
        jdbc.update(
                "UPDATE users SET place_id = 'bv', location_lat = 45.6543217, location_lng = 25.6012347 WHERE id = ?",
                mara.id());
        jdbc.update(
                "UPDATE users SET place_id = 'bv', location_lat = 46.7712345, location_lng = 23.5823456 WHERE id = ?",
                andrei.id());
        playedTogether(andrei, ioana);

        JsonNode g = newGroup(andrei, groupInput("Volei", "volleyball"));
        ok(join(mara, g));
        ok(invite(andrei, g, ioana));

        List<String> seenByAndrei = List.of(
                ok(group(andrei, g)).toString(),
                ok(members(andrei, g)).toString(),
                ok(mine(andrei)).toString(),
                ok(page(andrei, g.get("code").asString())).toString(),
                ok(call(andrei.token(), "GET", "/api/v1/me/notifications", null))
                        .toString());
        String marasRequest = memberIdOf(ok(members(andrei, g)).get("requests"), mara);
        List<String> afterAnswers =
                List.of(ok(answer(andrei, g, marasRequest, "accept")).toString());
        for (String body : concat(seenByAndrei, afterAnswers)) {
            assertThat(body)
                    .doesNotContain("Popescu")
                    .doesNotContain("mara@example.com")
                    .doesNotContain("45.6543217")
                    .doesNotContain("25.6012347")
                    .doesNotContain("Vasilescu")
                    .doesNotContain("ioana@example.com")
                    .doesNotContainIgnoringCase("phone");
        }

        List<String> seenByMara = List.of(
                ok(group(mara, g)).toString(),
                ok(members(mara, g)).toString(),
                ok(mine(mara)).toString(),
                ok(page(mara, g.get("code").asString())).toString(),
                ok(get("/api/v1/public/group-invites/" + g.get("code").asString()))
                        .toString(),
                ok(call(mara.token(), "GET", "/api/v1/me/notifications", null)).toString());
        List<String> seenByIoana = List.of(
                ok(group(ioana, g)).toString(),
                ok(call(ioana.token(), "GET", "/api/v1/me/notifications", null)).toString(),
                ok(call(ioana.token(), "POST", "/api/v1/groups/" + id(g) + "/invitation/accept", null))
                        .toString(),
                ok(members(ioana, g)).toString());
        for (String body : concat(seenByMara, seenByIoana)) {
            assertThat(body)
                    .doesNotContain("Ionescu")
                    .doesNotContain("andrei@example.com")
                    .doesNotContain("46.7712345")
                    .doesNotContain("23.5823456")
                    .doesNotContainIgnoringCase("phone");
        }
        for (String body : seenByIoana) {
            assertThat(body).doesNotContain("Popescu").doesNotContain("mara@example.com");
        }

        // Names are there, by first name.
        assertThat(seenByIoana.getLast()).contains("Andrei").contains("Mara");

        // A member is shown by these fields only.
        JsonNode member = ok(members(ioana, g)).get("members").get(0);
        List<String> fields = new ArrayList<>();
        member.propertyNames().forEach(fields::add);
        assertThat(fields)
                .containsExactlyInAnyOrder(
                        "memberId", "userId", "firstName", "initial", "level", "organiser", "subgroup", "joinedAt");
    }

    private static List<String> concat(List<String> a, List<String> b) {
        List<String> all = new ArrayList<>(a);
        all.addAll(b);
        return all;
    }
}
