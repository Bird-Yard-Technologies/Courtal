package app.courtal.photo;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;
import java.util.Optional;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReadParam;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;

/**
 * Turns an uploaded picture into the photo Courtal keeps: the right way up, at most {@value #MAX_SIDE} pixels on its
 * longer side, and drawn onto a new JPEG. Only the pixels are carried over, so the place, the time and the phone that
 * the file may name are gone.
 */
final class PhotoImages {

    static final int MAX_SIDE = 512;

    /** More than any phone takes; a larger one is only meant to use up memory. */
    static final long MAX_PIXELS = 120_000_000L;

    /** A picture is first read at up to this many times the final size, so shrinking it stays smooth. */
    private static final int READ_AT = 4;

    private static final float QUALITY = 0.85f;

    private PhotoImages() {}

    /** The photo to keep, or empty when the bytes are not a JPEG or PNG that can be read. */
    static Optional<byte[]> prepare(byte[] upload) {
        String format = format(upload);
        if (format == null) {
            return Optional.empty();
        }
        try {
            BufferedImage picture = read(upload, format);
            if (picture == null) {
                return Optional.empty();
            }
            int orientation = "jpeg".equals(format) ? orientation(upload) : 1;
            return Optional.of(jpeg(upright(shrink(picture), orientation)));
        } catch (IOException | RuntimeException e) {
            // A damaged file, or colours the reader does not know. The person can choose another photo.
            return Optional.empty();
        }
    }

    /** What the file is, by its first bytes, never by its name or declared type. */
    static String format(byte[] b) {
        if (b.length >= 8
                && (b[0] & 0xFF) == 0x89
                && b[1] == 'P'
                && b[2] == 'N'
                && b[3] == 'G'
                && b[4] == 0x0D
                && b[5] == 0x0A
                && b[6] == 0x1A
                && b[7] == 0x0A) {
            return "png";
        }
        if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return "jpeg";
        }
        return null;
    }

    private static BufferedImage read(byte[] upload, String format) throws IOException {
        Iterator<ImageReader> readers = ImageIO.getImageReadersByFormatName(format);
        ImageReader reader = readers.next();
        try (ImageInputStream in =
                new javax.imageio.stream.MemoryCacheImageInputStream(new ByteArrayInputStream(upload))) {
            reader.setInput(in, true, true);
            int width = reader.getWidth(0);
            int height = reader.getHeight(0);
            if ((long) width * height > MAX_PIXELS) {
                return null;
            }
            // Skips pixels while reading, so a very large picture never sits in memory whole.
            int step = Math.max(1, Math.max(width, height) / (MAX_SIDE * READ_AT));
            ImageReadParam param = reader.getDefaultReadParam();
            param.setSourceSubsampling(step, step, 0, 0);
            return reader.read(0, param);
        } finally {
            reader.dispose();
        }
    }

    /** Halves the picture until it is close, then draws the final size. A picture already small keeps its size. */
    private static BufferedImage shrink(BufferedImage picture) {
        BufferedImage current = picture;
        while (true) {
            int longest = Math.max(current.getWidth(), current.getHeight());
            double scale = Math.max(0.5, Math.min(1.0, (double) MAX_SIDE / longest));
            int width = Math.max(1, (int) Math.round(current.getWidth() * scale));
            int height = Math.max(1, (int) Math.round(current.getHeight() * scale));
            BufferedImage next = canvas(width, height);
            Graphics2D g = next.createGraphics();
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.drawImage(current, 0, 0, width, height, null);
            g.dispose();
            current = next;
            if (Math.max(width, height) <= MAX_SIDE) {
                return current;
            }
        }
    }

    /** Applies the camera's orientation (EXIF 1 to 8), which is lost with the rest of what the file says. */
    private static BufferedImage upright(BufferedImage picture, int orientation) {
        if (orientation <= 1 || orientation > 8) {
            return picture;
        }
        int w = picture.getWidth();
        int h = picture.getHeight();
        AffineTransform turn = switch (orientation) {
            case 2 -> new AffineTransform(-1, 0, 0, 1, w, 0);
            case 3 -> new AffineTransform(-1, 0, 0, -1, w, h);
            case 4 -> new AffineTransform(1, 0, 0, -1, 0, h);
            case 5 -> new AffineTransform(0, 1, 1, 0, 0, 0);
            case 6 -> new AffineTransform(0, 1, -1, 0, h, 0);
            case 7 -> new AffineTransform(0, -1, -1, 0, h, w);
            default -> new AffineTransform(0, -1, 1, 0, 0, w);
        };
        boolean sideways = orientation >= 5;
        BufferedImage turned = canvas(sideways ? h : w, sideways ? w : h);
        Graphics2D g = turned.createGraphics();
        g.drawImage(picture, turn, null);
        g.dispose();
        return turned;
    }

    /** White, for the see-through parts of a PNG. */
    private static BufferedImage canvas(int width, int height) {
        BufferedImage canvas = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = canvas.createGraphics();
        g.setColor(Color.WHITE);
        g.fillRect(0, 0, width, height);
        g.dispose();
        return canvas;
    }

    private static byte[] jpeg(BufferedImage picture) throws IOException {
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ImageOutputStream stream = new javax.imageio.stream.MemoryCacheImageOutputStream(out)) {
            writer.setOutput(stream);
            ImageWriteParam param = writer.getDefaultWriteParam();
            param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            param.setCompressionQuality(QUALITY);
            writer.write(null, new IIOImage(picture, null, null), param);
        } finally {
            writer.dispose();
        }
        return out.toByteArray();
    }

    /** The EXIF orientation of a JPEG, 1 (as it is) when the file does not say. */
    static int orientation(byte[] b) {
        int i = 2;
        while (i + 4 <= b.length && (b[i] & 0xFF) == 0xFF) {
            int marker = b[i + 1] & 0xFF;
            if (marker == 0xFF) {
                i++; // padding between segments
                continue;
            }
            if (marker == 0xDA || marker == 0xD9) {
                return 1; // the picture itself starts here
            }
            int length = (b[i + 2] & 0xFF) << 8 | (b[i + 3] & 0xFF);
            int start = i + 4;
            int end = Math.min(b.length, i + 2 + length);
            if (marker == 0xE1
                    && start + 14 <= end
                    && b[start] == 'E'
                    && b[start + 1] == 'x'
                    && b[start + 2] == 'i'
                    && b[start + 3] == 'f') {
                return orientationIn(b, start + 6, end);
            }
            if (length < 2) {
                return 1;
            }
            i += 2 + length;
        }
        return 1;
    }

    /** Reads tag 0x0112 of the first directory of the TIFF block that EXIF is. */
    private static int orientationIn(byte[] b, int tiff, int end) {
        boolean little = b[tiff] == 'I';
        long directory = tiff + number(b, tiff + 4, 4, little);
        if (directory + 2 > end) {
            return 1;
        }
        int entries = (int) number(b, (int) directory, 2, little);
        for (int e = 0; e < entries; e++) {
            int at = (int) directory + 2 + e * 12;
            if (at + 12 > end) {
                return 1;
            }
            if (number(b, at, 2, little) == 0x0112) {
                int value = (int) number(b, at + 8, 2, little);
                return value >= 1 && value <= 8 ? value : 1;
            }
        }
        return 1;
    }

    private static long number(byte[] b, int at, int bytes, boolean little) {
        long n = 0;
        for (int i = 0; i < bytes; i++) {
            n = n << 8 | (b[at + (little ? bytes - 1 - i : i)] & 0xFF);
        }
        return n;
    }
}
