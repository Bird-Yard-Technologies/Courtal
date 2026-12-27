package app.courtal.whatsapp;

import app.courtal.ai.AiPrices;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.json.JsonMapper;

/** The language model the bot talks to: OpenAI's when {@code OPENAI_API_KEY} is set, otherwise none (buttons only). */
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
    LanguageModel languageModel(WhatsAppSettings settings, JsonMapper json, AiPrices prices) {
        return settings.openaiApiKey().isEmpty()
                ? OFF
                : new OpenAIModel(
                        settings.openaiApiKey(),
                        settings.openaiModel(),
                        settings.openaiReasoningEffort(),
                        settings.openaiBaseUrl(),
                        json,
                        prices);
    }
}
