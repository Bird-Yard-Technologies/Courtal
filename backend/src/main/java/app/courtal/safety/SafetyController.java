package app.courtal.safety;

import app.courtal.api.SafetyApi;
import app.courtal.api.model.BlockedPlayerDto;
import app.courtal.api.model.BlockedPlayersPageDto;
import app.courtal.api.model.ReportInputDto;
import app.courtal.api.model.ReportReceiptDto;
import app.courtal.api.model.SuspendInputDto;
import app.courtal.api.model.SuspensionDto;
import app.courtal.auth.CurrentUser;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** Reports, blocks and the team's suspensions (decision D29, Q2). */
@RestController
class SafetyController implements SafetyApi {

    private final Reports reports;
    private final Blocks blocks;
    private final Suspensions suspensions;

    SafetyController(Reports reports, Blocks blocks, Suspensions suspensions) {
        this.reports = reports;
        this.blocks = blocks;
        this.suspensions = suspensions;
    }

    @Override
    public ResponseEntity<ReportReceiptDto> sendReport(ReportInputDto body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(reports.send(CurrentUser.id(), body));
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
        return ResponseEntity.ok(suspensions.suspend(CurrentUser.id(), userId, body.getNote()));
    }

    @Override
    public ResponseEntity<Void> reinstatePlayer(UUID userId) {
        suspensions.reinstate(CurrentUser.id(), userId);
        return ResponseEntity.noContent().build();
    }
}
