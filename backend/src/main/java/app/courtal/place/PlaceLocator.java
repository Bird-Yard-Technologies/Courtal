package app.courtal.place;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.zip.GZIPInputStream;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LinearRing;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.prep.PreparedGeometry;
import org.locationtech.jts.geom.prep.PreparedGeometryFactory;
import org.locationtech.jts.index.strtree.STRtree;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Which town or commune of Romania a location is in (decision D5), from the boundaries in
 * {@code places/boundaries.json.gz}, held in memory.
 *
 * <p>The boundaries are simplified to about 50 m, so a location right on a border may fall just outside both sides. A
 * location in no boundary goes to the nearest place within {@link #NEAR_BORDER_DEGREES}; further out, it is not in
 * Romania.
 */
@Component
public class PlaceLocator {

    private static final Logger log = LoggerFactory.getLogger(PlaceLocator.class);

    /** About 300 m: more than the simplification can move a border. */
    static final double NEAR_BORDER_DEGREES = 0.003;

    private final GeometryFactory geometries = new GeometryFactory();
    private final STRtree index = new STRtree();
    private final int size;

    private record Area(String placeId, Geometry shape, PreparedGeometry prepared) {}

    public PlaceLocator(@Value("${courtal.places.boundaries}") Resource boundaries) {
        int count = 0;
        try (InputStream in = new GZIPInputStream(boundaries.getInputStream())) {
            JsonNode places = JsonMapper.builder().build().readTree(in).get("places");
            for (Map.Entry<String, JsonNode> e : places.properties()) {
                Geometry shape = shape(e.getValue());
                index.insert(
                        shape.getEnvelopeInternal(),
                        new Area(e.getKey(), shape, PreparedGeometryFactory.prepare(shape)));
                count++;
            }
        } catch (IOException e) {
            throw new IllegalStateException("Cannot read the place boundaries from " + boundaries, e);
        }
        index.build();
        size = count;
        log.info("Place boundaries ready: {} places", size);
    }

    /** How many places have a boundary. */
    public int size() {
        return size;
    }

    /** The id of the place the location is in, or empty when it is not in Romania. */
    public Optional<String> placeAt(double lat, double lng) {
        Point point = geometries.createPoint(new Coordinate(lng, lat));
        for (Area a : candidates(new Envelope(point.getCoordinate()))) {
            if (a.prepared().covers(point)) {
                return Optional.of(a.placeId());
            }
        }
        Envelope near = new Envelope(point.getCoordinate());
        near.expandBy(NEAR_BORDER_DEGREES);
        Area nearest = null;
        double best = NEAR_BORDER_DEGREES;
        for (Area a : candidates(near)) {
            double d = a.shape().distance(point);
            if (d <= best) {
                best = d;
                nearest = a;
            }
        }
        return Optional.ofNullable(nearest).map(Area::placeId);
    }

    @SuppressWarnings("unchecked")
    private List<Area> candidates(Envelope envelope) {
        return index.query(envelope);
    }

    /** A place's polygons: a list of polygons, each a list of rings, each a list of [lng, lat]. */
    private Geometry shape(JsonNode polygons) {
        List<Polygon> parts = new ArrayList<>();
        for (JsonNode polygon : polygons) {
            LinearRing shell = ring(polygon.get(0));
            LinearRing[] holes = new LinearRing[polygon.size() - 1];
            for (int i = 1; i < polygon.size(); i++) {
                holes[i - 1] = ring(polygon.get(i));
            }
            parts.add(geometries.createPolygon(shell, holes));
        }
        return parts.size() == 1 ? parts.getFirst() : geometries.createMultiPolygon(parts.toArray(Polygon[]::new));
    }

    private LinearRing ring(JsonNode points) {
        Coordinate[] coordinates = new Coordinate[points.size()];
        for (int i = 0; i < points.size(); i++) {
            JsonNode p = points.get(i);
            coordinates[i] = new Coordinate(p.get(0).asDouble(), p.get(1).asDouble());
        }
        return geometries.createLinearRing(coordinates);
    }
}
