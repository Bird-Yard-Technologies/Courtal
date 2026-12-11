package app.courtal.notification;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.SecureRandom;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * A push service and browsers for tests: it receives pushes on localhost and decrypts them the way a browser does
 * (RFC 8291), so the tests read what a person's browser would show.
 */
final class TestPushService implements AutoCloseable {

    static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();

    /** A browser: its push keys, the way {@code PushSubscription.toJSON()} gives them. */
    record Browser(String endpoint, KeyPair keys, byte[] auth) {
        String p256dh() {
            return B64.encodeToString(WebPush.uncompressed((ECPublicKey) keys.getPublic()));
        }

        String authSecret() {
            return B64.encodeToString(auth);
        }
    }

    /** One push as received: its headers and the browser's decrypted payload. */
    record Received(String path, Map<String, String> headers, String payload) {}

    private final HttpServer server;
    private final List<Received> received = new ArrayList<>();
    private final Map<String, Browser> browsers = new ConcurrentHashMap<>();
    private final Map<String, Integer> answers = new ConcurrentHashMap<>();

    TestPushService() throws Exception {
        server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        server.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            byte[] body = exchange.getRequestBody().readAllBytes();
            Map<String, String> headers = new ConcurrentHashMap<>();
            exchange.getRequestHeaders().forEach((k, v) -> headers.put(k.toLowerCase(), String.join(",", v)));
            Browser browser = browsers.get(path);
            String payload;
            try {
                payload = browser == null ? null : decrypt(body, browser);
            } catch (Exception e) {
                payload = "UNREADABLE: " + e;
            }
            synchronized (received) {
                received.add(new Received(path, headers, payload));
            }
            exchange.sendResponseHeaders(answers.getOrDefault(path, 201), -1);
            exchange.close();
        });
        server.start();
    }

    Browser browser(String name) throws Exception {
        KeyPairGenerator gen = KeyPairGenerator.getInstance("EC");
        gen.initialize(new ECGenParameterSpec("secp256r1"));
        byte[] auth = new byte[16];
        new SecureRandom().nextBytes(auth);
        String path = "/push/" + name;
        Browser b =
                new Browser("http://localhost:" + server.getAddress().getPort() + path, gen.generateKeyPair(), auth);
        browsers.put(path, b);
        return b;
    }

    /** From now on the push service answers this status for the browser, for example 410 when it is gone. */
    void answer(Browser browser, int status) {
        answers.put(java.net.URI.create(browser.endpoint()).getPath(), status);
    }

    List<Received> received(Browser browser) {
        String path = java.net.URI.create(browser.endpoint()).getPath();
        synchronized (received) {
            return received.stream().filter(r -> r.path().equals(path)).toList();
        }
    }

    void clear() {
        synchronized (received) {
            received.clear();
        }
        answers.clear();
    }

    @Override
    public void close() {
        server.stop(0);
    }

    /** What the browser does with an aes128gcm push (RFC 8291 section 3). */
    static String decrypt(byte[] body, Browser browser) throws Exception {
        ByteBuffer in = ByteBuffer.wrap(body);
        byte[] salt = new byte[16];
        in.get(salt);
        int recordSize = in.getInt();
        byte[] asPublic = new byte[in.get() & 0xff];
        in.get(asPublic);
        byte[] cipherText = new byte[in.remaining()];
        in.get(cipherText);
        if (recordSize < cipherText.length) {
            throw new IllegalStateException("More than one record");
        }
        KeyAgreement ecdh = KeyAgreement.getInstance("ECDH");
        ecdh.init(browser.keys().getPrivate());
        ecdh.doPhase(WebPush.publicKey(asPublic), true);
        byte[] uaPublic = WebPush.uncompressed((ECPublicKey) browser.keys().getPublic());
        byte[] keyInfo = concat("WebPush: info\0".getBytes(StandardCharsets.US_ASCII), uaPublic, asPublic);
        byte[] ikm = WebPush.hkdf(browser.auth(), ecdh.generateSecret(), keyInfo, 32);
        byte[] cek = WebPush.hkdf(salt, ikm, "Content-Encoding: aes128gcm\0".getBytes(StandardCharsets.US_ASCII), 16);
        byte[] nonce = WebPush.hkdf(salt, ikm, "Content-Encoding: nonce\0".getBytes(StandardCharsets.US_ASCII), 12);
        Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
        aes.init(Cipher.DECRYPT_MODE, new SecretKeySpec(cek, "AES"), new GCMParameterSpec(128, nonce));
        byte[] plain = aes.doFinal(cipherText);
        int end = plain.length - 1;
        while (end >= 0 && plain[end] == 0) {
            end--;
        }
        if (end < 0 || plain[end] != 2) {
            throw new IllegalStateException("No last-record delimiter");
        }
        return new String(Arrays.copyOf(plain, end), StandardCharsets.UTF_8);
    }

    /** A new VAPID key pair, base64url: [public, private]. */
    static String[] vapidKeys() throws Exception {
        KeyPairGenerator gen = KeyPairGenerator.getInstance("EC");
        gen.initialize(new ECGenParameterSpec("secp256r1"));
        KeyPair pair = gen.generateKeyPair();
        byte[] d = new byte[32];
        byte[] s = ((ECPrivateKey) pair.getPrivate()).getS().toByteArray();
        int len = Math.min(s.length, 32);
        System.arraycopy(s, s.length - len, d, 32 - len, len);
        return new String[] {
            B64.encodeToString(WebPush.uncompressed((ECPublicKey) pair.getPublic())), B64.encodeToString(d)
        };
    }

    private static byte[] concat(byte[]... parts) {
        int n = 0;
        for (byte[] p : parts) {
            n += p.length;
        }
        ByteBuffer b = ByteBuffer.allocate(n);
        for (byte[] p : parts) {
            b.put(p);
        }
        return b.array();
    }
}
