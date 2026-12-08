# infra

Local services, Dockerfiles and deployment files.

**Owner:** agent A (backend).

## Local services

`docker-compose.yml` runs everything the backend needs on a developer machine. Start it from the repository root:

```
docker compose -f infra/docker-compose.yml up -d
```

| Service | Image | Ports | What it is for |
|---|---|---|---|
| `postgres` | `postgres:16-alpine` | 5432 | The database. Data is kept in the `postgres-data` volume |
| `s3` | `rustfs/rustfs` | 9000 (S3 API), 9001 (console) | S3-compatible storage for bug report screenshots and venue photos. Data is kept in the `s3-data` volume |
| `s3-init` | `amazon/aws-cli` | none | Creates the bucket, then exits |
| `mailpit` | `axllent/mailpit` | 1025 (SMTP), 8025 (web page) | Catches every email the backend sends |

- **Why RustFS:** the plan said MinIO, but MinIO no longer publishes community Docker images. RustFS speaks the same S3 API. The backend uses the plain AWS S3 SDK, so any S3-compatible store works, including the one used in production (decision D14).
- **Settings:** every setting has a local default. To change them, copy `../.env.example` to `infra/.env`.

Production containers come in E11.
