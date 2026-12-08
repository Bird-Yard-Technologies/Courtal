package app.courtal.common.storage;

import org.springframework.boot.health.autoconfigure.contributor.ConditionalOnEnabledHealthIndicator;
import org.springframework.boot.health.contributor.AbstractHealthIndicator;
import org.springframework.boot.health.contributor.Health;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.services.s3.S3Client;

/** Reports DOWN in /actuator/health when the bucket cannot be reached. Disable with management.health.storage.enabled. */
@Component("storage")
@ConditionalOnEnabledHealthIndicator("storage")
class StorageHealthIndicator extends AbstractHealthIndicator {

    private final S3Client s3;
    private final StorageProperties props;

    StorageHealthIndicator(S3Client s3, StorageProperties props) {
        super("Storage health check failed");
        this.s3 = s3;
        this.props = props;
    }

    @Override
    protected void doHealthCheck(Health.Builder builder) {
        s3.headBucket(b -> b.bucket(props.bucket()));
        builder.up().withDetail("bucket", props.bucket());
    }
}
