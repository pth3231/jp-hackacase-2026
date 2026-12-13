# kaeribin API

From backend/ use Python 3.12+ and `uv sync --locked`. Run
`uv run uvicorn app.main:app --reload`. GET /health requires no database.
Run `uv run pytest -m "not docker"` for fast tests or `uv run pytest --cov`
with Docker for the disposable PostgreSQL and S3 tests.

Settings read the repository root .env. Process variables take precedence.
Use the root .env.example and supply DATABASE_URL privately with the
postgresql+psycopg driver. Encode special characters in credentials.
Compose publishes port 5432, so check for an existing local server first.

Alembic shares the application engine unless a test supplies an explicit
sqlalchemy.url. Verify the target before applying revisions. The empty
0001 baseline establishes revision history. Register future ORM models
in app/models/__init__.py for autogeneration. See the root README for
the shared OpenAPI workflow and development scripts.

## Scanning (#34)

Migrate through 0006 and set `QR_SECRET` (>= 32 chars). Run `scripts.seed_drivers`
before `scripts.seed_dispatch`: the latter gives every trip without a driver the
first driver by email and prints who that is (safe to re-run).

The shipper's booking carries `qr_token`. A driver sends `POST /api/scans` with
`token`, `step`, `vehicle` and optionally `location`. Steps: `pickup`, then
`hub_in` and `hub_out` wherever the vehicle changes, then `delivery`. A rejected
scan is stored and answers 400 (`invalid_token`, `expired_token`), 403
(`wrong_driver`, `wrong_vehicle`) or 409 (`wrong_state`, `replay`).

## Orders and dispatch (#31)

The existing shipment API accepts one goods line per booking. Order ownership is
always the signed-in shipper. Business name and billing address are declarations
captured for this order. No new account or reusable customer profile is created.

For an explicitly approved **empty disposable demo database**, migrate through
0005 and run `uv run python -m scripts.seed_dispatch` from backend. The script
inserts a small Tokyo T1 schedule relative to the current time, with two trucks,
two vans and outbound/return trips. It does nothing if vehicles already exist.
There is no startup seed or recurring timetable. Use the existing bootstrap and
sign-in instructions. Never use a shared database for tests.

- In the shipper web app select **Book transport**. My bookings shows persisted
  bookings. The original map and tracking examples are still demo data.
- Pick a scheduled truck segment and optional connecting van stops. Supply
  total kg and m³ for the whole line. Pallet quantities count against pallet
  slots. All legs use the vehicle's single published temperature zone. A trip's
  route code identifies its route. Vehicle and leg scheduling changes must
  participate in the same locking protocol as booking.
- Check the fare before confirming. The draft Tokyo pricing assumptions are in
  docs/architecture/pricing-and-standing-reservations.md. At acceptance the
  server recalculates from current fill. Prices are integer yen.
- POST /api/shipments requires Idempotency-Key. Reuse the key and identical body
  on transport errors. Reuse with different data returns 409. A matching active
  shipment on the same Japan pickup date returns POSSIBLE_DUPLICATE_ORDER.
  After checking the warning, confirm_duplicate allows a deliberate repeat.
  The accepted order stores the key and payload digest for its lifetime.
- Admin → Orders and trucks shows shipment details, trip times in JST, cargo
  manifests and free capacity per leg. Ops viewers can read. Ops managers and
  super admins may access PDFs and use explicit bearer authentication for
  cancellation or payment confirmation. Only unpaid, uncollected orders can
  be cancelled. Cancellation releases every allocation and voids documents.
- Cash issues 請求書 and card or bank transfer issues 納品書 at acceptance.
  領収書 is prepared but unavailable until a manager independently verifies
  payment in full and confirms it. There is no payment processor. Check the
  evidence outside the app before confirming. No payment data is collected
  beyond the method, amount, status and confirmation audit event.
- Preview an issued document and use Print preview, or download the PDF.
  PDFs are rendered on demand from PostgreSQL snapshots. No public object URL
  or persistent PDF copy is created. Physical print completion is not tracked.
  These are demo templates pending business review of issuer and tax details.

ReportLab embeds BIZ UDGothic Regular from the Google Fonts ofl/bizudgothic
distribution. See app/shipments/fonts/OFL.txt for the SIL Open Font License.
PDF_FONT_PATH optionally points to an alternative Japanese TrueType font.
PDF_ISSUER supplies the issuer name for new orders. Unsupported characters or
an unavailable font fail explicitly. Do not remove the license when distributing.

The web booking flow sends the quoted amount in `If-Price-Yen`. A changed fare
returns 409 PRICE_CHANGED and requires a fresh quote. API clients should send
this header on confirmation. Identical retries still resolve to the original
order. Booking rejects unsupported billing text before reserving cargo.
Migration 0005 also protects document identity, numbers, snapshots and existing
issuance timestamps against updates. Downgrade removes the dispatch tables and
the guard function. Only downgrade disposable data without a recovery plan.

Physical printing, payment-provider verification, production admin OIDC/MFA,
and deployment have not been validated by the local browser checks.
