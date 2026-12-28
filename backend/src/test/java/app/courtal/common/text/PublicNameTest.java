package app.courtal.common.text;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** A last name typed with the first is not shown to other players (COURTAL-400). */
class PublicNameTest {

    @ParameterizedTest
    @CsvSource({
        "Dan Marinescu, Dan, Marinescu",
        "'  Ana  Maria Pop ', Ana, Maria Pop",
        "Dan\u00a0Marinescu, Dan, Marinescu",
        "Ana-Maria, Ana-Maria,",
        "Andrei P., Andrei P.,",
        "Andrei P. Pop, Andrei P., Pop",
        "Ștefan 2, Ștefan 2,",
        "Ion Ț, Ion Ț,",
        "Li Wu, Li, Wu",
    })
    void onlyTheFirstWordIsShown(String typed, String shown, String rest) {
        assertThat(PublicName.of(typed)).isEqualTo(shown);
        assertThat(PublicName.rest(typed)).isEqualTo(rest);
    }
}
