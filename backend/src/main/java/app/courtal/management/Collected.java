package app.courtal.management;

/**
 * What a venue collected for a booking, in RON (COURTAL-349). It stays when the price changes or the booking is
 * cancelled, since the money is still in the till.
 *
 * @param other marked as paid without saying how
 */
record Collected(int cash, int card, int other) {

    static final Collected NOTHING = new Collected(0, 0, 0);

    int total() {
        return cash + card + other;
    }

    /** Whether nothing is left to collect. {@code before}: whether it was paid, for a price of 0. */
    boolean covers(int price, boolean before) {
        return total() >= price && (total() > 0 || before);
    }

    /**
     * After someone paid the whole price: what was missing came this way. When nothing was missing, it only corrects how
     * all of it was paid; without saying how, it stays. Nothing is ever collected for a free booking.
     *
     * @param how {@code cash}, {@code card}, or null for not saying
     */
    Collected paid(int price, String how) {
        int missing = price - total();
        if (missing > 0) {
            return new Collected(
                    cash + ("cash".equals(how) ? missing : 0),
                    card + ("card".equals(how) ? missing : 0),
                    other + (how == null ? missing : 0));
        }
        return how == null || total() == 0 ? this : NOTHING.paid(total(), how);
    }

    /**
     * After what is above {@code price} was given back.
     *
     * @param how {@code cash} or {@code card}, also when it was paid the other way, which then is below zero as in the
     *     till; null for not saying: from the cash first, as it is over the counter
     */
    Collected downTo(int price, String how) {
        int back = Math.max(0, total() - price);
        if (how != null) {
            return "cash".equals(how)
                    ? new Collected(cash - back, card, other)
                    : new Collected(cash, card - back, other);
        }
        int fromCash = Math.min(back, cash);
        int fromOther = Math.min(back - fromCash, other);
        return new Collected(cash - fromCash, card - (back - fromCash - fromOther), other - fromOther);
    }

    /** {@code cash} or {@code card} when all of it came that way, or null. */
    String with() {
        return total() == 0 ? null : cash == total() ? "cash" : card == total() ? "card" : null;
    }
}
