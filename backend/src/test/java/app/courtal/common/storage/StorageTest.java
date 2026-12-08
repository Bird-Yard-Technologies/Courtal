package app.courtal.common.storage;

import static org.assertj.core.api.Assertions.assertThat;

import app.courtal.IntegrationTest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;

/** Stores and reads a file in the same S3-compatible service docker-compose runs, and checks the health indicator. */
class StorageTest extends IntegrationTest {

    static final GenericContainer<?> S3 = new GenericContainer<>("rustfs/rustfs:1.0.7")
            .withEnv("RUSTFS_ACCESS_KEY", "courtal")
            .withEnv("RUSTFS_SECRET_KEY", "courtal-test-secret")
            .withEnv("RUSTFS_REGION", "eu-central-1")
            .withExposedPorts(9000)
            .waitingFor(Wait.forListeningPort());

    static {
        S3.start();
    }

    @DynamicPropertySource
    static void storage(DynamicPropertyRegistry registry) {
        registry.add("courtal.storage.endpoint", () -> "http://" + S3.getHost() + ":" + S3.getMappedPort(9000));
        registry.add("courtal.storage.access-key", () -> "courtal");
        registry.add("courtal.storage.secret-key", () -> "courtal-test-secret");
        registry.add("courtal.storage.bucket", () -> "courtal-test");
        registry.add("management.health.storage.enabled", () -> "true");
        registry.add("management.endpoint.health.show-details", () -> "always");
    }

    @Autowired
    S3Client s3;

    @Test
    void storesAndReadsAFileAndReportsHealthy() throws Exception {
        createBucketOnce();

        s3.putObject(b -> b.bucket("courtal-test").key("bug-reports/1.txt"), RequestBody.fromString("screenshot"));
        String read = s3.getObjectAsBytes(b -> b.bucket("courtal-test").key("bug-reports/1.txt"))
                .asUtf8String();
        assertThat(read).isEqualTo("screenshot");

        HttpResponse<String> health = get("/actuator/health");
        assertThat(health.statusCode()).isEqualTo(200);
        assertThat(health.body()).contains("\"storage\":{").contains("\"bucket\":\"courtal-test\"");
    }

    private void createBucketOnce() {
        boolean exists =
                s3.listBuckets().buckets().stream().anyMatch(b -> b.name().equals("courtal-test"));
        if (!exists) {
            s3.createBucket(b -> b.bucket("courtal-test"));
        }
    }
}
