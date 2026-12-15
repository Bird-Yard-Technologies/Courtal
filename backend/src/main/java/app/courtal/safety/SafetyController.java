package app.courtal.safety;

import app.courtal.api.SafetyApi;
import app.courtal.api.model.BlockedPlayerDto;
import app.courtal.api.model.BlockedPlayersPageDto;
import app.courtal.api.model.ReportInputDto;
import app.courtal.api.model.ReportReceiptDto;
import app.courtal.api.model.SuspendInputDto;
import app.courtal.api.model.SuspensionDto;
import app.courtal.auth.CurrentUser;
import app.courtal.common.error.ApiException;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** Reports, blocks and the team's suspensions (decision D29, Q2). */
@RestController
class SafetyController implements SafetyApi {

    private final Blocks blocks;

    SafetyController(Blocks blocks) {
        this.blocks = blocks;
    }

    @Override
    public ResponseEntity<ReportReceiptDto> sendReport(ReportInputDto body) {
        throw ApiException.notImplemented("Reporting");
    }

    @Override
    public ResponseEntity<BlockedPlayersPageDto> listMyBlocks(String cursor, Integer limit) {
        return ResponseEntity.ok(blocks.list(CurrentUser.id(), cursor, limit));
    }

    @Override
    public ResponseEntity<BlockedPlayerDto> blockPlayer(UUID userId) {
        return ResponseEntity.ok(blocks.block(CurrentUser.id(), userId));
    }

    @Override
    public ResponseEntity<Void> unblockPlayer(UUID userId) {
        blocks.unblock(CurrentUser.id(), userId);
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<SuspensionDto> suspendPlayer(UUID userId, SuspendInputDto body) {
        throw ApiException.notImplemented("Suspending an account");
    }

    @Override
    public ResponseEntity<Void> reinstatePlayer(UUID userId) {
        throw ApiException.notImplemented("Suspending an account");
    }
}
