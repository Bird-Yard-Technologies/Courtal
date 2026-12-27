package app.courtal.whatsapp;

import app.courtal.api.MyWhatsappApi;
import app.courtal.api.model.MyWhatsAppDto;
import app.courtal.api.model.WhatsAppLinkDto;
import app.courtal.auth.CurrentUser;
import app.courtal.common.error.ApiException;
import java.net.URI;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.RestController;

/** Linking a player's own WhatsApp number to their account (COURTAL-273). */
@RestController
class MyWhatsAppController implements MyWhatsappApi {

    private final WhatsAppLinks links;
    private final WhatsAppSettings settings;
    private final JdbcTemplate jdbc;
    private final String number;

    MyWhatsAppController(
            WhatsAppLinks links,
            WhatsAppSettings settings,
            JdbcTemplate jdbc,
            @Value("${courtal.whatsapp.display-number:}") String number) {
        this.links = links;
        this.settings = settings;
        this.jdbc = jdbc;
        this.number = number.replaceAll("[^0-9]", "");
    }

    @Override
    public ResponseEntity<MyWhatsAppDto> getMyWhatsApp() {
        return ResponseEntity.ok(new MyWhatsAppDto(
                links.linkedAt(CurrentUser.id()).map(MyWhatsAppController::utc).orElse(null), available()));
    }

    @Override
    public ResponseEntity<Void> unlinkMyWhatsApp() {
        links.unlinkAccount(CurrentUser.id());
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<WhatsAppLinkDto> startWhatsAppLink() {
        if (!available()) {
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "whatsapp-unavailable",
                    "WhatsApp unavailable",
                    "WhatsApp is not available right now.");
        }
        List<String> language = jdbc.queryForList(
                "SELECT language::text FROM users WHERE id = ? AND language IS NOT NULL",
                String.class,
                CurrentUser.id());
        boolean english = !language.isEmpty() && language.getFirst().equalsIgnoreCase("en");
        WhatsAppLinks.Code code = links.newCode(CurrentUser.id());
        return ResponseEntity.ok(new WhatsAppLinkDto(
                URI.create("https://wa.me/" + number + "?text=" + (english ? "Connect" : "Conectare") + "%20"
                        + code.code()),
                utc(code.expiresAt())));
    }

    private boolean available() {
        return settings.on() && !number.isEmpty();
    }

    private static OffsetDateTime utc(Instant i) {
        return i.atOffset(ZoneOffset.UTC);
    }
}
