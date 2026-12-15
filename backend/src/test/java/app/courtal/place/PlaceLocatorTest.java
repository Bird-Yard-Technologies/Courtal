package app.courtal.place;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

/** Finding the town or commune of a location from the packaged boundaries (COURTAL-134), without a database. */
class PlaceLocatorTest {

    static PlaceLocator locator;

    @BeforeAll
    static void readTheBoundaries() {
        locator = new PlaceLocator(new ClassPathResource("places/boundaries.json.gz"));
    }

    @Test
    void everyTownAndCommuneHasABoundary() {
        assertThat(locator.size()).isBetween(3150, 3200);
    }

    @Test
    void findsTheCitiesOfTheOldPicker() {
        assertThat(locator.placeAt(46.7712, 23.6236)).contains("cluj"); // Piața Unirii, Cluj-Napoca
        assertThat(locator.placeAt(44.4268, 26.1025)).contains("buc"); // central Bucharest
        assertThat(locator.placeAt(45.6427, 25.5887)).contains("bv"); // central Brașov
        assertThat(locator.placeAt(45.7537, 21.2257)).contains("tm"); // central Timișoara
        assertThat(locator.placeAt(47.1585, 27.6014)).contains("iasi"); // central Iași
        assertThat(locator.placeAt(47.6567, 23.5850)).contains("bm"); // central Baia Mare
    }

    @Test
    void findsACommune() {
        // Parcul Sportiv Florești, a venue of the seed.
        assertThat(locator.placeAt(46.738791, 23.500972)).contains("floresti-cj");
        // The centre of Voluntari, in Ilfov.
        assertThat(locator.placeAt(44.4906, 26.1773)).contains("voluntari-if");
    }

    @Test
    void outsideRomaniaThereIsNoPlace() {
        assertThat(locator.placeAt(47.4979, 19.0402)).isEmpty(); // Budapest
        assertThat(locator.placeAt(44.0, 30.5)).isEmpty(); // the Black Sea, far off the coast
    }
}
