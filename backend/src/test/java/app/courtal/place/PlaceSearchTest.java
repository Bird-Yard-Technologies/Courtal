package app.courtal.place;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.api.model.PlaceKindDto;
import app.courtal.user.Language;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The place search's folding and order (COURTAL-136), without a database. */
class PlaceSearchTest {

    private static Places.Entry place(String id, String name, String kind, String county) {
        return new Places.Entry(id, name, kind, county, id, name, name, 0, 0);
    }

    private static final List<Places.Entry> PLACES = List.of(
            place("baia-sv", "Baia", "commune", "Suceava"),
            place("baia-sprie-mm", "Baia Sprie", "town", "Maramureș"),
            place("bm", "Baia Mare", "municipality", "Maramureș"),
            place("paraul-baia", "Pârâul Baia", "commune", "Cluj"),
            place("orasul-baia", "Orașul Baia", "town", "Alba"),
            place("baia-tl", "Baia", "commune", "Tulcea"),
            place("bv", "Brașov", "municipality", "Brașov"),
            place("cluj", "Cluj-Napoca", "municipality", "Cluj"));

    private static List<String> ids(String q, int limit) {
        return Places.rank(PLACES, q, limit).stream().map(Places.Entry::id).toList();
    }

    @Test
    void foldsCaseAccentsAndBothFormsOfTheRomanianLetters() {
        assertThat(Places.fold("Brașov")).isEqualTo("brasov");
        assertThat(Places.fold("Braşov")).as("s with cedilla").isEqualTo("brasov");
        assertThat(Places.fold("Timișoara")).isEqualTo(Places.fold("Timişoara"));
        assertThat(Places.fold("Țețchea")).isEqualTo("tetchea");
        assertThat(Places.fold("Ţeţchea")).as("t with cedilla").isEqualTo("tetchea");
        assertThat(Places.fold("Băile Tușnad")).isEqualTo("baile tusnad");
        assertThat(Places.fold("Câmpia Turzii")).isEqualTo("campia turzii");
        assertThat(Places.fold("Întorsura Buzăului")).isEqualTo("intorsura buzaului");
        assertThat(Places.fold("  Cluj-Napoca ")).isEqualTo("cluj napoca");
        assertThat(Places.fold(null)).isEmpty();
    }

    @Test
    void findsANameWhateverTheCaseAndAccents() {
        assertThat(ids("brasov", 10)).containsExactly("bv");
        assertThat(ids("BRAȘOV", 10)).containsExactly("bv");
        assertThat(ids("braşov", 10)).containsExactly("bv");
        assertThat(ids("cluj napoca", 10)).containsExactly("cluj");
        assertThat(ids("napoca", 10)).containsExactly("cluj");
        assertThat(ids("zzz", 10)).isEmpty();
        assertThat(ids("  ", 10)).isEmpty();
    }

    @Test
    void namesThatStartWithTheSearchComeFirstThenTownsBeforeCommunes() {
        assertThat(ids("baia", 10))
                .containsExactly(
                        // Names that start with "baia": the municipality, the town, then the communes by county.
                        "bm",
                        "baia-sprie-mm",
                        "baia-sv",
                        "baia-tl",
                        // Names that only contain it, again towns before communes.
                        "orasul-baia",
                        "paraul-baia");
    }

    @Test
    void returnsAtMostTheLimit() {
        assertThat(ids("baia", 2)).containsExactly("bm", "baia-sprie-mm");
    }

    @Test
    void aResultCarriesItsCityInTheReadersLanguage() {
        Places.Entry floresti = new Places.Entry(
                "floresti-cj", "Florești", "commune", "Cluj", "cluj", "Cluj-Napoca", "Cluj-Napoca", 46.74, 23.5);
        assertThat(floresti.toDto(Language.en).getKind()).isEqualTo(PlaceKindDto.COMMUNE);
        assertThat(floresti.toDto(Language.en).getCityId()).isEqualTo("cluj");
        Places.Entry voluntari = new Places.Entry(
                "voluntari-if", "Voluntari", "town", "Ilfov", "buc", "Bucharest", "București", 44.49, 26.18);
        assertThat(voluntari.toDto(Language.en).getCityName()).isEqualTo("Bucharest");
        assertThat(voluntari.toDto(Language.ro).getCityName()).isEqualTo("București");
    }
}
