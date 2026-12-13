# Phone agent (#35)

A browser "phone call" in Japanese that books a shipment through the normal API, then answers
"where is my shipment?". Rules only: no language model, and nothing the caller says is stored.

1. Once: create the phone-desk **shipper** account by signing up in the web app, then put
   `PHONE_DESK_EMAIL` and `PHONE_DESK_PASSWORD` in the root `.env`.
2. With the backend running: `cd phone-agent && uv run python -m agent`
3. Open http://127.0.0.1:8200. Use Chrome for speech; typing works everywhere.

It listens on this machine only, because whoever opens the page books on the phone desk's account.

Limits: trips between bases only (no van stops, no changing trucks, so Okutama to Ota cannot be
booked), medium boxes, standard reservations.
