package app.courtal.match;

import app.courtal.api.MatchRequestsApi;
import app.courtal.api.model.MatchRequestDto;
import app.courtal.api.model.MatchRequestInputDto;
import app.courtal.api.model.MatchRequestsPageDto;
import app.courtal.api.model.MatchesPageDto;
import app.courtal.auth.CurrentUser;
import java.net.URI;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** Find a match: my requests and the games that fit them. */
@RestController
class MatchRequestController implements MatchRequestsApi {

    private final MatchRequests requests;

    MatchRequestController(MatchRequests requests) {
        this.requests = requests;
    }

    @Override
    public ResponseEntity<MatchRequestsPageDto> listMatchRequests(String cursor, Integer limit) {
        return ResponseEntity.ok(requests.list(CurrentUser.id(), cursor, limit));
    }

    @Override
    public ResponseEntity<MatchRequestDto> createMatchRequest(MatchRequestInputDto body) {
        MatchRequestDto created = requests.create(CurrentUser.id(), body);
        return ResponseEntity.created(URI.create("/api/v1/me/match-requests/" + created.getId()))
                .body(created);
    }

    @Override
    public ResponseEntity<MatchRequestDto> getMatchRequest(UUID requestId) {
        return ResponseEntity.ok(requests.get(CurrentUser.id(), requestId));
    }

    @Override
    public ResponseEntity<MatchRequestDto> updateMatchRequest(UUID requestId, MatchRequestInputDto body) {
        return ResponseEntity.ok(requests.update(CurrentUser.id(), requestId, body));
    }

    @Override
    public ResponseEntity<MatchRequestDto> cancelMatchRequest(UUID requestId) {
        return ResponseEntity.ok(requests.cancel(CurrentUser.id(), requestId));
    }

    @Override
    public ResponseEntity<MatchesPageDto> listMatches(UUID requestId, String cursor, Integer limit) {
        return ResponseEntity.ok(requests.matches(CurrentUser.id(), requestId, cursor, limit));
    }
}
