package app.courtal.place;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.zip.GZIPInputStream;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LinearRing;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.impl.PackedCoordinateSequence;
import org.locationtech.jts.geom.impl.PackedCoordinateSequenceFactory;
import org.locationtech.jts.geom.prep.PreparedGeometry;
import org.locationtech.jts.geom.prep.PreparedGeometryFactory;
import org.locationtech.jts.index.strtree.STRtree;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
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

    // Packed coordinates: two doubles per point instead of an object each (about 650,000 points in all).
    private final GeometryFactory geometries = new GeometryFactory(PackedCoordinateSequenceFactory.DOUBLE_FACTORY);
    private final Resource boundaries;
    private volatile Index index;

    private record Area(String placeId, Geometry shape, PreparedGeometry prepared) {}

    private record Index(STRtree tree, int size) {}

    /** The boundaries are read on first use, not at start, so a backend or a test that never asks pays nothing. */
    public PlaceLocator(@Value("${courtal.places.boundaries}") Resource boundaries) {
        this.boundaries = boundaries;
    }

    /** How many places have a boundary. */
    public int size() {
        return index().size();
    }

    /** The id of the place the location is in, or empty when it is not in Romania. */
    public Optional<String> placeAt(double lat, double lng) {
        STRtree tree = index().tree();
        Point point = geometries.createPoint(new Coordinate(lng, lat));
        for (Area a : candidates(tree, new Envelope(point.getCoordinate()))) {
            if (a.prepared().covers(point)) {
                return Optional.of(a.placeId());
            }
        }
        Envelope near = new Envelope(point.getCoordinate());
        near.expandBy(NEAR_BORDER_DEGREES);
        Area nearest = null;
        double best = NEAR_BORDER_DEGREES;
        for (Area a : candidates(tree, near)) {
            double d = a.shape().distance(point);
            if (d <= best) {
                best = d;
                nearest = a;
            }
        }
        return Optional.ofNullable(nearest).map(Area::placeId);
    }

    @SuppressWarnings("unchecked")
    private static List<Area> candidates(STRtree tree, Envelope envelope) {
        return tree.query(envelope);
    }

    private Index index() {
        Index found = index;
        if (found == null) {
            synchronized (this) {
                found = index;
                if (found == null) {
                    found = load();
                    index = found;
                }
            }
        }
        return found;
    }

    /**
     * Reads {@code {"places": {"<id>": [polygon, ...]}}}, where a polygon is a list of rings and a ring a list of
     * {@code [lng, lat]}, as a stream: the file is about 13 MB of JSON, too much to hold as a tree.
     */
    private Index load() {
        STRtree tree = new STRtree();
        int count = 0;
        try (InputStream in = new GZIPInputStream(boundaries.getInputStream());
                JsonParser p = JsonMapper.builder().build().createParser(in)) {
            expect(p.nextToken(), JsonToken.START_OBJECT);
            while (p.nextToken() == JsonToken.PROPERTY_NAME) {
                String field = p.currentName();
                p.nextToken();
                if (!field.equals("places")) {
                    p.skipChildren();
                    continue;
                }
                expect(p.currentToken(), JsonToken.START_OBJECT);
                while (p.nextToken() == JsonToken.PROPERTY_NAME) {
                    String placeId = p.currentName();
                    expect(p.nextToken(), JsonToken.START_ARRAY);
                    Geometry shape = polygons(p);
                    tree.insert(
                            shape.getEnvelopeInternal(),
                            new Area(placeId, shape, PreparedGeometryFactory.prepare(shape)));
                    count++;
                }
            }
        } catch (IOException | JacksonException e) {
            throw new IllegalStateException("Cannot read the place boundaries from " + boundaries, e);
        }
        tree.build();
        log.info("Place boundaries ready: {} places", count);
        return new Index(tree, count);
    }

    /** From the start of a place's list of polygons to its end. */
    private Geometry polygons(JsonParser p) {
        List<Polygon> parts = new ArrayList<>();
        while (p.nextToken() == JsonToken.START_ARRAY) {
            List<LinearRing> rings = new ArrayList<>();
            while (p.nextToken() == JsonToken.START_ARRAY) {
                rings.add(ring(p));
            }
            parts.add(geometries.createPolygon(
                    rings.getFirst(), rings.subList(1, rings.size()).toArray(LinearRing[]::new)));
        }
        return parts.size() == 1 ? parts.getFirst() : geometries.createMultiPolygon(parts.toArray(Polygon[]::new));
    }

    /** From the start of a ring to its end. */
    private LinearRing ring(JsonParser p) {
        double[] xy = new double[64];
        int n = 0;
        while (p.nextToken() == JsonToken.START_ARRAY) {
            if (n + 2 > xy.length) {
                xy = Arrays.copyOf(xy, xy.length * 2);
            }
            p.nextToken();
            xy[n++] = p.getDoubleValue(); // lng
            p.nextToken();
            xy[n++] = p.getDoubleValue(); // lat
            expect(p.nextToken(), JsonToken.END_ARRAY);
        }
        return geometries.createLinearRing(new PackedCoordinateSequence.Double(Arrays.copyOf(xy, n), 2, 0));
    }

    private static void expect(JsonToken found, JsonToken wanted) {
        if (found != wanted) {
            throw new IllegalStateException(
                    "The place boundaries are malformed: " + wanted + " expected, " + found + " found");
        }
    }
}
