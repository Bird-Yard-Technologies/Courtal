package app.courtal.common;

import java.lang.reflect.Method;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.converter.Converter;
import org.springframework.core.convert.converter.ConverterFactory;
import org.springframework.format.FormatterRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Lets query and path parameters use the contract's enum values ({@code ?language=ro}). The generated enums are named
 * {@code RO}, {@code EN} and parse their contract value with a static {@code fromValue}; other enums fall back to
 * {@code valueOf}.
 */
@Configuration(proxyBeanMethods = false)
class GeneratedEnumConverters implements WebMvcConfigurer {

    @Override
    public void addFormatters(FormatterRegistry registry) {
        registry.addConverterFactory(new ContractEnums());
    }

    @SuppressWarnings({"rawtypes", "unchecked"})
    static final class ContractEnums implements ConverterFactory<String, Enum> {

        @Override
        public <T extends Enum> Converter<String, T> getConverter(Class<T> type) {
            Method fromValue;
            try {
                fromValue = type.getMethod("fromValue", String.class);
            } catch (NoSuchMethodException e) {
                fromValue = null;
            }
            Method parser = fromValue;
            return source -> {
                if (source == null || source.isBlank()) {
                    return null;
                }
                if (parser != null) {
                    try {
                        return (T) parser.invoke(null, source.trim());
                    } catch (ReflectiveOperationException e) {
                        throw new IllegalArgumentException("Unexpected value '" + source + "'", e.getCause());
                    }
                }
                return (T) Enum.valueOf(type, source.trim());
            };
        }
    }
}
