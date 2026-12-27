package app.courtal.ai;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.Deque;

/** A budget without a database: enough for everyone unless a test says otherwise, and what was spent. */
public class FakeBudget extends AiBudget {

    public long spent;

    /** What {@link #check} answers, one after another; the last one stays. */
    public final Deque<Left> answers = new ArrayDeque<>();

    public FakeBudget() {
        super(null, Clock.fixed(Instant.parse("2026-12-16T08:00:00Z"), ZoneOffset.UTC), 50, 500, 180);
    }

    @Override
    public Left check(AiPerson person) {
        return answers.isEmpty() ? Left.ENOUGH : answers.size() == 1 ? answers.peek() : answers.poll();
    }

    @Override
    public void spend(AiPerson person, long costMicros) {
        spent += costMicros;
    }
}
