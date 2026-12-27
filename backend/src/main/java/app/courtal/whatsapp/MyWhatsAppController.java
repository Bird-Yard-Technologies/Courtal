package app.courtal.whatsapp;

import app.courtal.api.MyWhatsappApi;
import app.courtal.api.model.MyWhatsAppDto;
import app.courtal.api.model.WhatsAppLinkDto;
import app.courtal.common.error.ApiException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** Linking a player's own WhatsApp number to their account. The contract for now; COURTAL-273 builds it. */
@RestController
class MyWhatsAppController implements MyWhatsappApi {

    @Override
    public ResponseEntity<MyWhatsAppDto> getMyWhatsApp() {
        throw notYet();
    }

    @Override
    public ResponseEntity<Void> unlinkMyWhatsApp() {
        throw notYet();
    }

    @Override
    public ResponseEntity<WhatsAppLinkDto> startWhatsAppLink() {
        throw notYet();
    }

    private static ApiException notYet() {
        return ApiException.notImplemented("Linking WhatsApp (COURTAL-273)");
    }
}
