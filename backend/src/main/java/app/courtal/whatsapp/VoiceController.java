package app.courtal.whatsapp;

import app.courtal.api.VoiceApi;
import app.courtal.api.model.VoiceAnswerDto;
import app.courtal.api.model.VoiceAssistantDto;
import app.courtal.api.model.VoiceConversationDto;
import app.courtal.api.model.VoiceMessageDto;
import app.courtal.api.model.VoiceOfferDto;
import app.courtal.api.model.VoiceReplyDto;
import app.courtal.auth.CurrentUser;
import app.courtal.common.error.ApiException;
import app.courtal.user.Language;
import app.courtal.user.RequestLanguage;
import java.time.ZoneOffset;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/** Talking to the assistant in the app (COURTAL-305). */
@RestController
class VoiceController implements VoiceApi {

    private static final Logger log = LoggerFactory.getLogger(VoiceController.class);

    private final VoiceConversations conversations;

    VoiceController(VoiceConversations conversations) {
        this.conversations = conversations;
    }

    @Override
    public ResponseEntity<VoiceAssistantDto> getVoiceAssistant() {
        VoiceConversations.Allowance a = conversations.allowance(CurrentUser.id());
        return ResponseEntity.ok(new VoiceAssistantDto(
                a.available(),
                a.secondsLeft(),
                a.limit() == null ? null : VoiceAssistantDto.LimitEnum.fromValue(a.limit()),
                a.resumesOn()));
    }

    @Override
    public ResponseEntity<VoiceAnswerDto> startVoiceConversation(VoiceOfferDto in) {
        UUID me = CurrentUser.id();
        VoiceConversations.Allowance a = conversations.allowance(me);
        if (!a.available()) {
            throw unavailable();
        }
        if (a.secondsLeft() == 0) {
            throw new ApiException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "voice-limit-reached",
                    "Voice limit reached",
                    "You have used your time with the assistant for now.");
        }
        VoiceConversation.Where where = in.getLocation() == null
                ? null
                : new VoiceConversation.Where(
                        in.getLocation().getLat(), in.getLocation().getLng());
        try {
            VoiceConversations.Started s = conversations.start(
                    me, in.getSdp(), RequestLanguage.or(() -> Language.ro).name(), where, a.secondsLeft());
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(new VoiceAnswerDto(s.id(), s.answer(), s.secondsLeft()));
        } catch (VoiceLine.Unavailable e) {
            log.warn("A voice conversation could not start: {}", e.getMessage());
            throw unavailable();
        }
    }

    @Override
    public ResponseEntity<VoiceConversationDto> getVoiceConversation(UUID conversationId) {
        VoiceConversations.State s = own(conversationId);
        return ResponseEntity.ok(new VoiceConversationDto(
                s.id(),
                s.endedAt() == null ? null : s.endedAt().atOffset(ZoneOffset.UTC),
                s.endedBecause() == null ? null : VoiceConversationDto.EndedBecauseEnum.fromValue(s.endedBecause())));
    }

    @Override
    public ResponseEntity<Void> endVoiceConversation(UUID conversationId) {
        own(conversationId);
        conversations.stop(conversationId, CurrentUser.id());
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<Void> typeToVoiceConversation(UUID conversationId, VoiceMessageDto in) {
        if (!going(conversationId).typed(in.getText().strip())) {
            throw over();
        }
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<Void> answerVoiceConversation(UUID conversationId, VoiceReplyDto in) {
        boolean asked = going(conversationId).tapped(in.getAgreed()).orElseThrow(VoiceController::over);
        if (!asked) {
            throw new ApiException(
                    HttpStatus.CONFLICT, "nothing-asked", "Nothing asked", "No question waits for an answer.");
        }
        return ResponseEntity.noContent().build();
    }

    private VoiceConversation going(UUID id) {
        own(id);
        return conversations.going(id, CurrentUser.id()).orElseThrow(VoiceController::over);
    }

    private static ApiException over() {
        return new ApiException(
                HttpStatus.CONFLICT, "conversation-ended", "Conversation ended", "This conversation is over.");
    }

    private VoiceConversations.State own(UUID id) {
        return conversations
                .find(id, CurrentUser.id())
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "conversation-not-found",
                        "Conversation not found",
                        "This conversation does not exist."));
    }

    private static ApiException unavailable() {
        return new ApiException(
                HttpStatus.SERVICE_UNAVAILABLE,
                "voice-unavailable",
                "Voice unavailable",
                "The assistant is not available right now.");
    }
}
