package app.courtal.common.error;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Exists only in tests, to exercise the validation and error handling. */
@RestController
class ValidationProbeController {

    record Probe(
            @NotBlank(message = "Enter a name.") String name,
            @Min(value = 2, message = "At least 2.") int players) {}

    @PostMapping("/test/probe")
    Probe probe(@Valid @RequestBody Probe probe) {
        return probe;
    }

    @PostMapping("/test/boom")
    void boom() {
        throw new IllegalStateException("secret internal detail");
    }
}
