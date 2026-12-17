package app.courtal.common.mail;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.MailPreparationException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

/** Sends through SMTP: Mailpit locally, the provider's SMTP endpoint in production. */
@Component
class SmtpEmailSender implements EmailSender {

    private final JavaMailSender mail;
    private final String from;

    SmtpEmailSender(JavaMailSender mail, @Value("${courtal.mail.from}") String from) {
        this.mail = mail;
        this.from = from;
    }

    @Override
    public void send(Email email) {
        if (email.attachment() != null) {
            mail.send(withAttachment(email));
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(email.to());
        message.setSubject(email.subject());
        message.setText(email.text());
        mail.send(message);
    }

    private MimeMessage withAttachment(Email email) {
        MimeMessage message = mail.createMimeMessage();
        try {
            MimeMessageHelper parts = new MimeMessageHelper(message, true, "UTF-8");
            parts.setFrom(from);
            parts.setTo(email.to());
            parts.setSubject(email.subject());
            parts.setText(email.text());
            parts.addAttachment(
                    email.attachment().filename(),
                    new ByteArrayResource(email.attachment().content()),
                    email.attachment().mediaType());
        } catch (MessagingException e) {
            throw new MailPreparationException(e);
        }
        return message;
    }
}
