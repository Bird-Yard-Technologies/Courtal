plugins {
    java
    id("org.springframework.boot") version "4.2.0"
    id("io.spring.dependency-management") version "1.1.7"
    id("com.diffplug.spotless") version "8.12.0"
    id("org.openapi.generator") version "7.28.0"
}

group = "app.courtal"
version = "0.0.1-SNAPSHOT"

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-webmvc")
    implementation("org.springframework.boot:spring-boot-starter-websocket")
    implementation("org.springframework.boot:spring-boot-starter-validation")
    implementation("org.springframework.boot:spring-boot-starter-actuator")
    implementation("org.springframework.boot:spring-boot-starter-data-jpa")
    implementation("org.springframework.boot:spring-boot-starter-flyway")
    implementation("org.flywaydb:flyway-database-postgresql")
    implementation("org.springframework.boot:spring-boot-starter-mail")
    // Error tracking (COURTAL-102). Off until SENTRY_DSN is set.
    implementation("io.sentry:sentry-spring-boot-4-starter:8.68.0")
    implementation("io.sentry:sentry-logback:8.68.0")
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("org.springframework.boot:spring-boot-starter-security-oauth2-resource-server")
    // Argon2id password hashing.
    implementation("org.bouncycastle:bcprov-jdk18on:1.87")
    // The WhatsApp bot's understanding of plain messages, through Claude (COURTAL-254, decision D34).
    implementation("com.anthropic:anthropic-java:3.22.0")
    // Which town or commune a location is in (COURTAL-134, decision D5).
    implementation("org.locationtech.jts:jts-core:1.20.0")
    implementation(platform("software.amazon.awssdk:bom:2.60.4"))
    implementation("software.amazon.awssdk:s3")
    runtimeOnly("org.postgresql:postgresql")

    testImplementation("org.springframework.boot:spring-boot-starter-test")
    testImplementation("org.springframework.boot:spring-boot-testcontainers")
    testImplementation("org.testcontainers:testcontainers-junit-jupiter")
    testImplementation("org.testcontainers:testcontainers-postgresql")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

springBoot {
    // Writes build-info.properties, which the version endpoint reads.
    buildInfo()
}

// Server interfaces and models generated from the API contract (api/openapi.yaml) on every build, so the backend
// cannot drift from it. Controllers implement the generated *Api interfaces. Nothing generated is committed.
val generatedApiDir = layout.buildDirectory.dir("generated/openapi")

openApiGenerate {
    generatorName = "spring"
    inputSpec = rootProject.file("../api/openapi.yaml")
    outputDir = generatedApiDir
    apiPackage = "app.courtal.api"
    modelPackage = "app.courtal.api.model"
    modelNameSuffix = "Dto"
    cleanupOutput = true
    configOptions =
        mapOf(
            "interfaceOnly" to "true",
            "useSpringBoot4" to "true",
            "useJakartaEe" to "true",
            "useTags" to "true",
            "skipDefaultInterface" to "true",
            "openApiNullable" to "false",
            "documentationProvider" to "none",
            "annotationLibrary" to "none",
            "useBeanValidation" to "true",
            "performBeanValidation" to "false",
            "dateLibrary" to "java8",
            "sourceFolder" to "src/main/java",
            "hideGenerationTimestamp" to "true",
        )
}

sourceSets {
    main {
        java.srcDir(generatedApiDir.map { it.dir("src/main/java") })
    }
}

// The reference data comes from the build kit, the single source of truth, and is packaged into the jar.
// Both files must be there: a jar without them builds, but the app cannot start (seen in production on 2026-12-14,
// when the Docker build did not copy the survey).
val packagedData = listOf("../kit/data/seed.json", "../docs/level-survey.json")
tasks.named<ProcessResources>("processResources") {
    doFirst {
        packagedData.map { rootProject.file(it) }.filterNot { it.isFile }.forEach {
            throw GradleException("Missing ${it.path}: the backend packages it, so the build copies it in")
        }
    }
    from(rootProject.file("../kit/data/seed.json")) {
        into("seed")
    }
    // The level survey per sport (COURTAL-127, D24), written for the team in docs/level-survey.md.
    from(rootProject.file("../docs/level-survey.json")) {
        into("survey")
    }
}

tasks.named("compileJava") {
    dependsOn("openApiGenerate")
}

tasks.withType<Test> {
    useJUnitPlatform()
}

spotless {
    java {
        target("src/**/*.java")
        palantirJavaFormat()
        removeUnusedImports()
        trimTrailingWhitespace()
        endWithNewline()
    }
    kotlinGradle {
        target("*.gradle.kts")
        ktlint()
    }
}

// Formatting is part of the build: `./gradlew build` fails on unformatted code. Run `./gradlew spotlessApply` to fix.
tasks.named("check") {
    dependsOn("spotlessCheck")
}
