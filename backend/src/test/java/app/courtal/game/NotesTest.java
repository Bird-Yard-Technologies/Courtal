package app.courtal.game;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.common.text.ContactDetails;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** COURTAL-213: what an organiser may write to the players, and what counts as contact details. */
class NotesTest {

    @ParameterizedTest
    @ValueSource(
            strings = {
                "Call me on 0722 123 456",
                "0722123456",
                "0722.123.456",
                "0722-123-456",
                "07 22 12 34 56",
                "(0722) 123 456",
                "+40 722 123 456",
                "+40722123456",
                "0040722123456",
                "+40 0722 123 456",
                "722 123 456",
                "Fix: 0264 123 456",
                "0312345678",
                "+44 20 7946 0958",
                "Sună la 0 7 2 2 1 2 3 4 5 6",
                "０７２２１２３４５６",
                "0722​123​456",
                "andrei@example.com",
                "Scrie-mi pe Andrei.Pop+fotbal@Example.ro.",
                "andrei (at) example.com",
                "https://example.com/rules",
                "www.example.ro",
                "Grupul: wa.me/40722",
                "chat.whatsapp.com/AbC",
                "Plata pe revolut.me/andreipop",
                "bit.ly/regulile",
                "Vezi terenul pe example.ro",
                "t.me/fotbalcluj",
            })
    void contactDetailsAreFound(String text) {
        assertThat(ContactDetails.in(text)).as(text).isTrue();
    }

    @ParameterizedTest
    @ValueSource(
            strings = {
                "No slide tackles. Bring a light and a dark shirt.",
                "To 11, winners stay.",
                "Fără alunecări. Aduceți un tricou alb și unul negru.",
                "Jucăm până la 11, 15 sau 21. Câștigătorii rămân.",
                "Ne vedem la 18:45, începem la 19:00, terminăm la 20:30.",
                "19:00-20:30",
                "Mutat de pe 07.12.2026 19:30 pe 08.12.2026 19:30",
                "Din 12.12.2026 jucăm 6v6, 2 x 45 min.",
                "Terenul 3, intrarea din spate, codul 4512.",
                "25 RON de persoană, 200 RON terenul.",
                "Best of 3, sets to 25-23, 25-20, 15-13.",
                "Scor 10 - 8, 7 - 10, 10 - 9.",
                "Vin 12 oameni, 2 echipe de 6.",
                "Fără crampoane.La final strângem porțile.",
                "Respectați regulile... restul e joc",
                "Strada Plopilor 12, etaj 2, sala 204",
            })
    void ordinaryNotesAreAllowed(String text) {
        assertThat(ContactDetails.in(text)).as(text).isFalse();
    }

    @Test
    void notesKeepTheirLinesAndLoseTheRest() {
        assertThat(Notes.clean("  To 11.\r\nWinners stay.\u0007  ")).isEqualTo("To 11.\nWinners stay.");
        assertThat(Notes.clean(" \n ")).isNull();
        assertThat(Notes.clean("")).isNull();
        assertThat(Notes.clean(null)).isNull();
    }
}
