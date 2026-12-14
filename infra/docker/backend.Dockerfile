# syntax=docker/dockerfile:1
# The backend image. Build it from the repository root, because the build reads the API contract (api/), the
# seed data (kit/data/) and the level survey (docs/level-survey.json):
#   docker build -f infra/docker/backend.Dockerfile -t courtal-backend .

FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /src
COPY api/openapi.yaml api/openapi.yaml
COPY kit/data/seed.json kit/data/seed.json
COPY docs/level-survey.json docs/level-survey.json
COPY backend/ backend/
WORKDIR /src/backend
RUN --mount=type=cache,target=/root/.gradle sh ./gradlew --no-daemon bootJar \
    && cp "$(find build/libs -name '*.jar' ! -name '*-plain.jar')" /tmp/app.jar \
    && java -Djarmode=tools -jar /tmp/app.jar extract --layers --launcher --destination /extracted

FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S courtal && adduser -S -G courtal -H -h /app courtal
WORKDIR /app
# Dependencies change less often than our code, so they get their own layers.
COPY --from=build /extracted/dependencies/ ./
COPY --from=build /extracted/spring-boot-loader/ ./
COPY --from=build /extracted/snapshot-dependencies/ ./
COPY --from=build /extracted/application/ ./
USER courtal
EXPOSE 8080
ENV SPRING_PROFILES_ACTIVE=prod \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
# Ready once the app has started, which includes the database migrations.
HEALTHCHECK --interval=10s --timeout=3s --start-period=60s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/actuator/health/readiness || exit 1
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
