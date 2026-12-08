package app.courtal.auth;

import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/** Exists only in tests: a protected endpoint that says who is signed in. */
@RestController
class WhoAmIController {

    @GetMapping("/api/v1/test/whoami")
    Map<String, String> whoAmI() {
        return Map.of("userId", CurrentUser.id().toString());
    }

    @PostMapping("/api/v1/test/whoami")
    Map<String, String> whoAmIPost() {
        return whoAmI();
    }
}
