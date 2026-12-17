package app.courtal.photo;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** COURTAL-205: what becomes of an uploaded picture. */
class PhotoImagesTest {

    static final int RED = 0xFF0000;
    static final int BLUE = 0x0000FF;

    /** Red on the left half, blue on the right. */
    static BufferedImage halves(int width, int height, int type) {
        BufferedImage image = new BufferedImage(width, height, type);
        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                image.setRGB(x, y, 0xFF000000 | (x < width / 2 ? RED : BLUE));
            }
        }
        return image;
    }

    static byte[] encode(BufferedImage image, String format) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            assertThat(ImageIO.write(image, format, out)).isTrue();
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    static BufferedImage decode(byte[] photo) throws IOException {
        return ImageIO.read(new ByteArrayInputStream(photo));
    }

    /** Adds what a phone adds: an EXIF block with the orientation and a place, as text that is easy to look for. */
    public static byte[] withExif(byte[] jpeg, int orientation) {
        byte[] place = "GPS 46.7712 N 23.6236 E".getBytes(StandardCharsets.US_ASCII);
        ByteBuffer exif = ByteBuffer.allocate(6 + 8 + 2 + 12 + 4 + place.length);
        exif.put("Exif\0\0".getBytes(StandardCharsets.US_ASCII));
        exif.put("MM".getBytes(StandardCharsets.US_ASCII)).putShort((short) 42).putInt(8);
        exif.putShort((short) 1); // one entry: the orientation, one SHORT
        exif.putShort((short) 0x0112)
                .putShort((short) 3)
                .putInt(1)
                .putShort((short) orientation)
                .putShort((short) 0);
        exif.putInt(0).put(place);
        ByteBuffer out = ByteBuffer.allocate(jpeg.length + 4 + exif.capacity());
        out.put(jpeg, 0, 2).put((byte) 0xFF).put((byte) 0xE1).putShort((short) (2 + exif.capacity()));
        out.put(exif.array()).put(jpeg, 2, jpeg.length - 2);
        return out.array();
    }

    static boolean isRed(int rgb) {
        return (rgb >> 16 & 0xFF) > 180 && (rgb & 0xFF) < 80;
    }

    static boolean isBlue(int rgb) {
        return (rgb & 0xFF) > 180 && (rgb >> 16 & 0xFF) < 80;
    }

    @Test
    void aLargePhotoIsMadeSmallerAndKeepsItsShape() throws Exception {
        byte[] photo = PhotoImages.prepare(encode(halves(3000, 2000, BufferedImage.TYPE_INT_RGB), "jpeg"))
                .orElseThrow();

        BufferedImage kept = decode(photo);
        assertThat(kept.getWidth()).isEqualTo(512);
        assertThat(kept.getHeight()).isBetween(340, 342);
        assertThat(isRed(kept.getRGB(50, 170))).isTrue();
        assertThat(isBlue(kept.getRGB(460, 170))).isTrue();
    }

    @Test
    void aSmallPhotoIsNotMadeLarger() throws Exception {
        BufferedImage kept = decode(PhotoImages.prepare(encode(halves(120, 80, BufferedImage.TYPE_INT_RGB), "png"))
                .orElseThrow());
        assertThat(kept.getWidth()).isEqualTo(120);
        assertThat(kept.getHeight()).isEqualTo(80);
    }

    @Test
    void nothingElseOfTheFileIsKept() {
        byte[] upload = withExif(encode(halves(900, 600, BufferedImage.TYPE_INT_RGB), "jpeg"), 1);
        assertThat(new String(upload, StandardCharsets.ISO_8859_1)).contains("Exif", "GPS 46.7712");

        byte[] photo = PhotoImages.prepare(upload).orElseThrow();

        assertThat(new String(photo, StandardCharsets.ISO_8859_1)).doesNotContain("Exif", "GPS", "46.7712");
        assertThat(PhotoImages.format(photo)).isEqualTo("jpeg");
    }

    /** Where the red half ends up for each way a camera can be held. */
    @ParameterizedTest
    @CsvSource({"1,left", "2,right", "3,right", "4,left", "5,top", "6,top", "7,bottom", "8,bottom"})
    void thePhotoIsTurnedTheRightWayUp(int orientation, String red) throws Exception {
        byte[] upload = withExif(encode(halves(400, 200, BufferedImage.TYPE_INT_RGB), "jpeg"), orientation);
        assertThat(PhotoImages.orientation(upload)).isEqualTo(orientation);

        BufferedImage kept = decode(PhotoImages.prepare(upload).orElseThrow());

        int w = kept.getWidth();
        int h = kept.getHeight();
        assertThat(w > h).isEqualTo(orientation <= 4);
        int where = switch (red) {
            case "left" -> kept.getRGB(20, h / 2);
            case "right" -> kept.getRGB(w - 20, h / 2);
            case "top" -> kept.getRGB(w / 2, 20);
            default -> kept.getRGB(w / 2, h - 20);
        };
        assertThat(isRed(where)).as("red at the %s", red).isTrue();
    }

    @Test
    void theSeeThroughPartsOfAPngBecomeWhite() throws Exception {
        BufferedImage clear = new BufferedImage(60, 60, BufferedImage.TYPE_INT_ARGB);
        BufferedImage kept = decode(PhotoImages.prepare(encode(clear, "png")).orElseThrow());
        assertThat(kept.getRGB(30, 30) & 0xFFFFFF).isGreaterThan(0xF0F0F0);
    }

    @Test
    void anythingElseIsRefused() {
        byte[] jpeg = encode(halves(300, 200, BufferedImage.TYPE_INT_RGB), "jpeg");
        assertThat(PhotoImages.prepare("not a photo".getBytes(StandardCharsets.UTF_8)))
                .isEmpty();
        assertThat(PhotoImages.prepare(new byte[0])).isEmpty();
        assertThat(PhotoImages.prepare("RIFF\0\0\0\0WEBPVP8 ".getBytes(StandardCharsets.ISO_8859_1)))
                .isEmpty();
        // The first bytes of a JPEG and nothing a reader can use.
        assertThat(PhotoImages.prepare(java.util.Arrays.copyOf(jpeg, 20))).isEmpty();
        assertThat(PhotoImages.prepare(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE1, 0, 0}))
                .isEmpty();
    }

    @Test
    void aPictureThatWouldFillTheMemoryIsRefused() {
        // A PNG that says it is 40000 by 40000 pixels: refused from its header, before anything is read.
        ByteBuffer png = ByteBuffer.allocate(8 + 25);
        png.put(new byte[] {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A});
        png.putInt(13)
                .put("IHDR".getBytes(StandardCharsets.US_ASCII))
                .putInt(40000)
                .putInt(40000);
        png.put(new byte[] {8, 2, 0, 0, 0});
        java.util.zip.CRC32 crc = new java.util.zip.CRC32();
        crc.update(png.array(), 12, 17);
        png.putInt((int) crc.getValue());

        assertThat(PhotoImages.prepare(png.array())).isEmpty();
    }
}
