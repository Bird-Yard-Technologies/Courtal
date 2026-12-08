package app.courtal.game;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

/** {@code games.visibility}: "private" (only people with the link, the default) or "open" (anyone on Courtal). */
@Converter
class OpenToEveryoneConverter implements AttributeConverter<Boolean, String> {

    @Override
    public String convertToDatabaseColumn(Boolean open) {
        return Boolean.TRUE.equals(open) ? "open" : "private";
    }

    @Override
    public Boolean convertToEntityAttribute(String visibility) {
        return "open".equals(visibility);
    }
}
