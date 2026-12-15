package app.courtal.safety;

import app.courtal.api.SafetyApi;
import app.courtal.api.model.BlockedPlayerDto;
import app.courtal.api.model.BlockedPlayersPageDto;
import app.courtal.api.model.ReportInputDto;
import app.courtal.api.model.ReportReceiptDto;
import app.courtal.api.model.SuspendInputDto;
import app.courtal.api.model.SuspensionDto;
import app.courtal.common.error.ApiException;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** Reports, blocks and suspensions (COURTAL-169). They answer 501 until COURTAL-170 builds them. */
@RestController
class SafetyController implements SafetyApi {

    @Override
    public ResponseEntity<ReportReceiptDto> sendReport(ReportInputDto body) {
        throw ApiException.notImplemented("Reporting");
    }

    @Override
    public ResponseEntity<BlockedPlayersPageDto> listMyBlocks(String cursor, Integer limit) {
        throw ApiException.notImplemented("Blocking");
    }

    @Override
    public ResponseEntity<BlockedPlayerDto> blockPlayer(UUID userId) {
        throw ApiException.notImplemented("Blocking");
    }

    @Override
    public ResponseEntity<Void> unblockPlayer(UUID userId) {
        throw ApiException.notImplemented("Blocking");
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
