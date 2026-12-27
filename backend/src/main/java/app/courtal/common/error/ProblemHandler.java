package app.courtal.common.error;

import jakarta.validation.ConstraintViolationException;
import java.util.Comparator;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DatabindException;

/**
 * Turns every error into one problem+json format (RFC 9457): {@code type}, {@code title}, {@code status},
 * {@code detail}, {@code instance}, and {@code errors} (a list of field errors) for validation problems.
 */
@RestControllerAdvice
public class ProblemHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ProblemHandler.class);

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        List<FieldError> errors = ex.getBindingResult().getFieldErrors().stream()
                .map(e -> new FieldError(e.getField(), e.getDefaultMessage()))
                .sorted(Comparator.comparing(FieldError::field))
                .toList();
        return createResponseEntity(validationProblem(errors), headers, HttpStatus.BAD_REQUEST, request);
    }

    @Override
    protected ResponseEntity<Object> handleHandlerMethodValidationException(
            HandlerMethodValidationException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        List<FieldError> errors = ex.getParameterValidationResults().stream()
                .flatMap(r -> r.getResolvableErrors().stream()
                        .map(e -> new FieldError(r.getMethodParameter().getParameterName(), e.getDefaultMessage())))
                .toList();
        return createResponseEntity(validationProblem(errors), headers, HttpStatus.BAD_REQUEST, request);
    }

    /**
     * A query, path or form value of the wrong type, for example an enum value that does not exist: a field error on
     * that parameter, like any other validation problem.
     */
    @Override
    protected ResponseEntity<Object> handleTypeMismatch(
            TypeMismatchException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        String field = ex instanceof MethodArgumentTypeMismatchException m ? m.getName() : ex.getPropertyName();
        List<FieldError> errors =
                List.of(new FieldError(field == null ? "request" : field, "This value is not allowed."));
        return createResponseEntity(validationProblem(errors), headers, HttpStatus.BAD_REQUEST, request);
    }

    /** A query parameter that has to be there and is not. */
    @Override
    protected ResponseEntity<Object> handleMissingServletRequestParameter(
            MissingServletRequestParameterException ex,
            HttpHeaders headers,
            HttpStatusCode status,
            WebRequest request) {
        List<FieldError> errors = List.of(new FieldError(ex.getParameterName(), "This is required."));
        return createResponseEntity(validationProblem(errors), headers, HttpStatus.BAD_REQUEST, request);
    }

    /**
     * JSON that can be read, with a value that does not fit its field: a word for a number, a choice that does not
     * exist, a malformed date. A field error like any other, such as {@code days[0].from}. JSON that cannot be read
     * stays {@code bad-request}: there is no field to name.
     */
    @Override
    protected ResponseEntity<Object> handleHttpMessageNotReadable(
            HttpMessageNotReadableException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        String field = ex.getCause() instanceof DatabindException e ? fieldOf(e) : "";
        if (field.isEmpty()) {
            return super.handleHttpMessageNotReadable(ex, headers, status, request);
        }
        List<FieldError> errors = List.of(new FieldError(field, "This value is not allowed."));
        return createResponseEntity(validationProblem(errors), headers, HttpStatus.BAD_REQUEST, request);
    }

    private static String fieldOf(DatabindException ex) {
        StringBuilder path = new StringBuilder();
        for (JacksonException.Reference step : ex.getPath()) {
            if (step.getPropertyName() == null) {
                path.append('[').append(step.getIndex()).append(']');
            } else {
                path.append(path.isEmpty() ? "" : ".").append(step.getPropertyName());
            }
        }
        return path.toString();
    }

    /** A file larger than the server reads at all: the same problem as one just over the limit the app checks. */
    @Override
    protected ResponseEntity<Object> handleMaxUploadSizeExceededException(
            MaxUploadSizeExceededException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        boolean photo = request.getDescription(false).endsWith("/photo");
        FieldError error = photo
                ? new FieldError("photo", "Choose a photo of at most 5 MB.")
                : new FieldError("screenshot", "Keep the screenshot under 5 MB.");
        return createResponseEntity(validationProblem(List.of(error)), headers, HttpStatus.BAD_REQUEST, request);
    }

    /** A form without a file it needs. */
    @Override
    protected ResponseEntity<Object> handleMissingServletRequestPart(
            MissingServletRequestPartException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        List<FieldError> errors = List.of(new FieldError(ex.getRequestPartName(), "Choose a file."));
        return createResponseEntity(validationProblem(errors), headers, HttpStatus.BAD_REQUEST, request);
    }

    /** Errors the API reports on purpose, with their own type. */
    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ProblemDetail> handleApiException(ApiException ex) {
        ProblemDetail problem = ProblemDetail.forStatus(ex.status());
        problem.setType(ex.type());
        problem.setTitle(ex.title());
        problem.setDetail(ex.getMessage());
        ex.properties().forEach(problem::setProperty);
        ResponseEntity.BodyBuilder response = ResponseEntity.status(ex.status());
        if (ex.retryAfterSeconds() != null) {
            response.header(HttpHeaders.RETRY_AFTER, String.valueOf(ex.retryAfterSeconds()));
        }
        return response.body(problem);
    }

    /** A validation problem for one field, raised by code rather than by annotations. */
    public static ApiException fieldProblem(String field, String message) {
        return new FieldValidationException(field, message);
    }

    @ExceptionHandler(FieldValidationException.class)
    public ProblemDetail handleFieldValidation(FieldValidationException ex) {
        return validationProblem(List.of(new FieldError(ex.field, ex.getMessage())));
    }

    static final class FieldValidationException extends ApiException {
        private final String field;

        FieldValidationException(String field, String message) {
            super(HttpStatus.BAD_REQUEST, "validation", "Some fields are not valid", message);
            this.field = field;
        }
    }

    /** A path or query parameter that breaks the contract, for example a malformed invite code. */
    @ExceptionHandler(ConstraintViolationException.class)
    public ProblemDetail handleConstraintViolation(ConstraintViolationException ex) {
        List<FieldError> errors = ex.getConstraintViolations().stream()
                .map(v -> {
                    String path = v.getPropertyPath().toString();
                    return new FieldError(path.substring(path.lastIndexOf('.') + 1), v.getMessage());
                })
                .sorted(Comparator.comparing(FieldError::field))
                .toList();
        return validationProblem(errors);
    }

    /** Anything not handled elsewhere: log it, and never leak internals to the client. */
    @ExceptionHandler(Exception.class)
    public ProblemDetail handleUnexpected(Exception ex) {
        log.error("Unexpected error", ex);
        ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR);
        problem.setType(ProblemTypes.INTERNAL);
        problem.setTitle("Something went wrong");
        problem.setDetail("Try again in a moment.");
        return problem;
    }

    /** Gives problems created by Spring itself (404, 405, 415...) a Courtal type. */
    @Override
    protected ResponseEntity<Object> createResponseEntity(
            Object body, HttpHeaders headers, HttpStatusCode statusCode, WebRequest request) {
        if (body instanceof ProblemDetail problem
                && (problem.getType() == null
                        || "about:blank".equals(problem.getType().toString()))) {
            problem.setType(ProblemTypes.forStatus(statusCode.value()));
            if (statusCode.value() == 404) {
                // Spring's own text ("No static resource ...") describes internals, not the problem.
                problem.setDetail("Nothing exists at this address.");
            }
        }
        return super.createResponseEntity(body, headers, statusCode, request);
    }

    private static ProblemDetail validationProblem(List<FieldError> errors) {
        ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        problem.setType(ProblemTypes.VALIDATION);
        problem.setTitle("Some fields are not valid");
        problem.setDetail("Check the fields listed in errors.");
        problem.setProperty("errors", errors);
        return problem;
    }
}
