package app.courtal.management;

import app.courtal.api.CourtBookingsApi;
import app.courtal.api.model.CourtTimesDto;
import app.courtal.api.model.MyCourtBookingDto;
import app.courtal.api.model.MyCourtBookingInputDto;
import app.courtal.api.model.MyCourtBookingMoveDto;
import app.courtal.api.model.MyCourtBookingsPageDto;
import app.courtal.common.error.ApiException;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** Booking a court in the app (decision D35). The contract for now; COURTAL-274 builds it. */
@RestController
class CourtBookingsController implements CourtBookingsApi {

    @Override
    public ResponseEntity<CourtTimesDto> getCourtTimes(
            LocalDate day, String sportId, Integer lengthMinutes, String venueId) {
        throw notYet();
    }

    @Override
    public ResponseEntity<MyCourtBookingsPageDto> getMyCourtBookings(String when, String cursor, Integer limit) {
        throw notYet();
    }

    @Override
    public ResponseEntity<MyCourtBookingDto> bookCourt(MyCourtBookingInputDto in) {
        throw notYet();
    }

    @Override
    public ResponseEntity<MyCourtBookingDto> getMyCourtBooking(UUID bookingId) {
        throw notYet();
    }

    @Override
    public ResponseEntity<MyCourtBookingDto> moveMyCourtBooking(UUID bookingId, MyCourtBookingMoveDto in) {
        throw notYet();
    }

    @Override
    public ResponseEntity<MyCourtBookingDto> cancelMyCourtBooking(UUID bookingId) {
        throw notYet();
    }

    private static ApiException notYet() {
        return ApiException.notImplemented("Booking a court in the app (COURTAL-274)");
    }
}
