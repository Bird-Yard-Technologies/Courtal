package app.courtal.common.storage;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Where uploaded files are stored: any S3-compatible service. Locally the RustFS container from docker-compose. */
@ConfigurationProperties("courtal.storage")
public record StorageProperties(String endpoint, String region, String accessKey, String secretKey, String bucket) {}
