package app.courtal.common.error;

/** One invalid field in a validation problem: which field, and a short sentence saying what is wrong. */
public record FieldError(String field, String message) {}
