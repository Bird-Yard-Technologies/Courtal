package app.courtal.common.mail;

/**
 * Sends emails. Features depend on this interface, not on a provider, so the provider from decision D13 can be plugged
 * in later. Locally, emails go to Mailpit.
 */
public interface EmailSender {

    void send(Email email);
}
