package app.courtal.bugreport;

import app.courtal.api.BugReportsApi;
import app.courtal.api.model.BugAreaDto;
import app.courtal.api.model.BugReportReceiptDto;
import app.courtal.api.model.BugReportsPageDto;
import app.courtal.api.model.BugSeverityDto;
import app.courtal.auth.CurrentUser;
import java.util.UUID;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** {@code /api/v1/bug-reports}: sending a report, and the team's list and screenshots. */
@RestController
class BugReportController implements BugReportsApi {

    private final BugReports reports;

    BugReportController(BugReports reports) {
        this.reports = reports;
    }

    @Override
    public ResponseEntity<BugReportReceiptDto> sendBugReport(
            BugAreaDto area,
            String text,
            BugSeverityDto severity,
            String screen,
            String device,
            String os,
            String browser,
            String appVersion,
            MultipartFile screenshot) {
        BugReports.Form form = new BugReports.Form(area, text, severity, screen, device, os, browser, appVersion);
        return ResponseEntity.status(HttpStatus.CREATED).body(reports.send(CurrentUser.id(), form, screenshot));
    }

    @Override
    public ResponseEntity<BugReportsPageDto> listBugReports(BugSeverityDto severity, String cursor, Integer limit) {
        return ResponseEntity.ok(reports.list(CurrentUser.id(), severity, cursor, limit));
    }

    @Override
    public ResponseEntity<Resource> getBugReportScreenshot(UUID reportId) {
        BugReports.Screenshot s = reports.screenshot(CurrentUser.id(), reportId);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(s.mediaType()))
                .body(new ByteArrayResource(s.bytes()));
    }
}
