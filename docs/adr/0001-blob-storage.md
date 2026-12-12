# ADR 0001: Blob storage

- Status: **Proposed** (awaiting team approval)
- Date: 2026-12-12

## Context

We store delivery labels (PDF), proof-of-delivery photos, optional signatures and exported reports.
QR images are generated on demand, not stored. Blobs may hold personal data (APPI), so access is only
through short-lived presigned URLs. Hosting for FastAPI/PostgreSQL is **undecided** (local demo for now),
so the storage layer must not lock us to one cloud. **Decision from the team: run everything locally for now** (docker compose, no cloud account).

Criteria: Japan region (Tokyo/Osaka), S3-compatible API, presigned upload/download, lifecycle/retention,
encryption at rest, prototype cost, fit with the unknown deploy target, and a local emulator for tests.

## Options

Pricing is stated only as order of magnitude from general knowledge; verify before committing spend.

| Option | Japan region | S3-compatible | Presigned URLs | Lifecycle | Encryption at rest | Cost at ~1M objects/month | Local emulation |
|---|---|---|---|---|---|---|---|
| **AWS S3** | Tokyo `ap-northeast-1`, Osaka `ap-northeast-3` | Native | Yes (SigV4) | Yes | Default SSE-S3, KMS optional | Low; request fees dominate, still cents to a few dollars | LocalStack, s3mock |
| **Google Cloud Storage** | Tokyo `asia-northeast1`, Osaka `asia-northeast2` | Via XML/interop API + HMAC keys (partial) | Yes (V4 signed URLs) | Yes | Default | Similar to S3 | s3mock via interop is imperfect |
| **Cloudflare R2** | No guaranteed Japan region (location hints/jurisdictions only), residency not assured | Mostly | Yes | Yes | Yes | Lowest (no egress fees) | s3mock |
| **Azure Blob** | Japan East/West | No (own API; needs a gateway) | SAS tokens, not S3 presign | Yes | Default | Similar to S3 | Azurite |
| **Self-hosted MinIO** | Wherever we host it | Native | Yes | Yes | Needs KMS setup | Ops cost, not per-object | Is the emulator, but see below |

Finding while setting up tests: MinIO's community container images could not be pulled (Docker Hub
`minio/minio` denied; `quay.io/minio/minio` returned 401). Do not depend on MinIO for local tests or hosting.
We use `adobe/s3mock` as the local emulator instead.

## Decision

1. Code against an **S3-compatible interface** (`app.storage.BlobStorage`), implemented by `S3BlobStorage` (boto3).
   Providers swap by configuration (`S3_ENDPOINT_URL`, bucket, region, keys), not code.
2. **For now: local only**, using `adobe/s3mock` from `docker-compose.yml` as the runtime store; no cloud bucket is provisioned.
3. **Production default once we deploy: AWS S3 in Tokyo (`ap-northeast-1`)** unless the hosting decision picks another cloud.
   It is the only option that is natively S3, in Japan, with presigned URLs and lifecycle rules without caveats.
4. **Local and CI tests: `adobe/s3mock`** through testcontainers; `docker-compose.yml` runs it for manual work.
5. Buckets are private. Clients only ever receive presigned URLs (short expiry). Retention via lifecycle rules.

## Consequences

- Cheap to switch to GCS (interop) or R2 later; Azure would need a new adapter.
- s3mock is an emulator, not S3: it does not validate signatures or IAM. Presign correctness against real S3
  is unverified until a staging bucket exists.
- If data residency in Japan is a hard requirement, R2 is excluded.
- Revisit when hosting is chosen; if it is Google Cloud, GCS becomes the natural default.
