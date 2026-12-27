package app.courtal.common.error;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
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

    enum Choice {
        ONE,
        TWO
    }

    record Part(int minutes) {}

    record Typed(int count, Choice choice, LocalDate day, UUID id, List<Part> parts) {}

    @PostMapping("/test/typed")
    Typed typed(@RequestBody Typed typed) {
        return typed;
    }

    @PostMapping("/test/asks")
    LocalDate asks(@RequestParam LocalDate from) {
        return from;
    }

    @PostMapping("/test/boom")
    void boom() {
        throw new IllegalStateException("secret internal detail");
    }
}
