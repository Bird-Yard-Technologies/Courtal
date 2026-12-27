package app.courtal.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.whatsapp.VenueNames.Name;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/** A venue is found by what somebody most likely meant (COURTAL-340). */
class VenueNamesTest {

    private static final List<Name> ALL = Stream.of(
                    "Clubul de Tenis „Enjoy”",
                    "Baza demo Courtal",
                    "Terenuri tenis Clujana",
                    "Baza Sportivă Gheorgheni",
                    "Winners Sports Club",
                    "Arena Padel 1",
                    "Arena Padel 2")
            .map(n -> new Name(UUID.randomUUID(), n))
            .toList();

    private static List<String> closest(String said) {
        return VenueNames.closest(said, ALL).stream().map(Name::name).toList();
    }

    @Test
    void aNameSaidLooselyHeardWrongOrMistypedIsFound() {
        for (String said : List.of(
                "Enjoy",
                "la enjoy",
                "En Joy",
                "Engioi",
                "Injoy",
                "enjoi",
                "Enjoi Tennis Club",
                "clubul Enjoy din Cluj",
                "enjoyul")) {
            assertThat(closest(said)).as(said).containsExactly("Clubul de Tenis „Enjoy”");
        }
        assertThat(closest("baza demo")).containsExactly("Baza demo Courtal");
        assertThat(closest("courtal demo")).containsExactly("Baza demo Courtal");
        assertThat(closest("Clujeana")).containsExactly("Terenuri tenis Clujana");
        assertThat(closest("Georgeni")).containsExactly("Baza Sportivă Gheorgheni");
        assertThat(closest("uiners")).containsExactly("Winners Sports Club");
    }

    @Test
    void severalAreGivenOnlyWhenTheyFitAboutAsWell() {
        assertThat(closest("Arena Padel")).containsExactlyInAnyOrder("Arena Padel 1", "Arena Padel 2");
        assertThat(closest("Arena Padel 2")).containsExactly("Arena Padel 2");
    }

    @Test
    void somethingElseFindsNothing() {
        for (String said : List.of("", "Transilvania", "Wimbledon", "mâine la 19", "da", "un teren", "xyz")) {
            assertThat(closest(said)).as(said).isEmpty();
        }
    }
}
