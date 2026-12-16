package app.courtal.whatsapp;

import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** The language model the bot talks to: Claude when {@code ANTHROPIC_API_KEY} is set, otherwise none (buttons only). */
@Configuration(proxyBeanMethods = false)
class AssistantConfig {

    static final LanguageModel OFF = new LanguageModel() {
        @Override
        public boolean on() {
            return false;
        }

        @Override
        public Conversation start(
                String instructions, String context, List<ToolSpec> tools, List<Turn> history, String message) {
            throw new IllegalStateException("No language model is set up");
        }
    };

    @Bean
    LanguageModel languageModel(WhatsAppSettings settings) {
        return settings.anthropicApiKey().isEmpty()
                ? OFF
                : new ClaudeModel(settings.anthropicApiKey(), settings.anthropicModel());
    }
}
