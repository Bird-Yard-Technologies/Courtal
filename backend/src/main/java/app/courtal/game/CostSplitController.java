package app.courtal.game;

import app.courtal.api.PaymentsApi;
import app.courtal.api.model.CostSplitDto;
import app.courtal.api.model.CostSplitInputDto;
import app.courtal.api.model.MyPaymentDto;
import app.courtal.api.model.SetInSplitRequestDto;
import app.courtal.api.model.SetPaidRequestDto;
import app.courtal.auth.CurrentUser;
import app.courtal.common.error.ApiException;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** Split the cost and payment requests (decision D9: requests only, no money moves through Courtal). */
@RestController
class CostSplitController implements PaymentsApi {

    private final CostSplits splits;

    CostSplitController(CostSplits splits) {
        this.splits = splits;
    }

    @Override
    public ResponseEntity<CostSplitDto> getCostSplit(UUID gameId) {
        return ResponseEntity.ok(splits.get(CurrentUser.id(), gameId));
    }

    @Override
    public ResponseEntity<CostSplitDto> setCostSplit(UUID gameId, CostSplitInputDto body) {
        return ResponseEntity.ok(splits.set(CurrentUser.id(), gameId, body));
    }

    @Override
    public ResponseEntity<CostSplitDto> setPlayerPaid(UUID gameId, UUID membershipId, SetPaidRequestDto body) {
        return ResponseEntity.ok(splits.setPaid(CurrentUser.id(), gameId, membershipId, body.getPaid()));
    }

    @Override
    public ResponseEntity<CostSplitDto> setLateLeaverInSplit(
            UUID gameId, UUID membershipId, SetInSplitRequestDto body) {
        throw ApiException.notImplemented("Including a late leaver in the cost split (COURTAL-210)");
    }

    @Override
    public ResponseEntity<CostSplitDto> sendPaymentRequests(UUID gameId) {
        return ResponseEntity.ok(splits.sendRequests(CurrentUser.id(), gameId));
    }

    @Override
    public ResponseEntity<CostSplitDto> sendPaymentReminder(UUID gameId) {
        return ResponseEntity.ok(splits.sendReminder(CurrentUser.id(), gameId));
    }

    @Override
    public ResponseEntity<MyPaymentDto> getMyPayment(UUID gameId) {
        return ResponseEntity.ok(splits.myPayment(CurrentUser.id(), gameId));
    }
}
