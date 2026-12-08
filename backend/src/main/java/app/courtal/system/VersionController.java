package app.courtal.system;

import app.courtal.api.SystemApi;
import app.courtal.api.model.VersionDto;
import java.time.ZoneOffset;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.info.BuildProperties;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** {@code GET /api/v1/version}: which build is running. Implements the interface generated from the contract. */
@RestController
class VersionController implements SystemApi {

    private final ObjectProvider<BuildProperties> build;

    VersionController(ObjectProvider<BuildProperties> build) {
        this.build = build;
    }

    @Override
    public ResponseEntity<VersionDto> getVersion() {
        BuildProperties props = build.getIfAvailable();
        if (props == null) {
            return ResponseEntity.ok(new VersionDto("courtal-backend", "dev"));
        }
        VersionDto version = new VersionDto(props.getArtifact(), props.getVersion());
        if (props.getTime() != null) {
            version.setBuiltAt(props.getTime().atOffset(ZoneOffset.UTC));
        }
        return ResponseEntity.ok(version);
    }
}
