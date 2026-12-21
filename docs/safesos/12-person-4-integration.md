# Live alert and notification integration

## Current live source

`pnpm worker:sachet` polls NDMA SACHET's public India CAP feed at `https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml`. The connector follows CAP links only on `sachet.ndma.gov.in`, accepts public Actual alerts, stores source attribution and the original CAP record, and handles updates and cancellations. A verified one-shot run imported 40 current official alerts into Supabase. Current feed items may be for areas outside Delhi or North Maharashtra; SafeSOS must not imply a warning applies locally unless its geometry matches the selected area.

The source connector imports alerts; it does not automatically publish new SafeSOS notices or send pushes. An authorized coordinator must create or review the notice, approve it, and queue it. The worker deliberately excludes test, expired, unapproved, and untargeted notices.

## Run locally

Use Node 24.24.0 and pnpm 12.30.1. Put Supabase's session-pooler URL in ignored `.env.local` with `sslmode=verify-full`. The app uses the checked-in public Supabase root CA at `packages/database/certs/supabase-prod-ca-2021.crt` and verifies the server certificate. Never put database credentials or API keys in the client or commit `.env.local`.

```powershell
pnpm install --frozen-lockfile
node --env-file=.env.local scripts/migrate.mjs
pnpm dev
```

Keep `DEMO_MODE=false`. To poll the feed once, run `node --env-file-if-exists=.env.local apps/worker/sachet-cap.mjs --once`. For continuous ingestion, run `pnpm worker:sachet`.

## Browser push

The browser subscription API is authenticated and user-initiated. VAPID keys are generated with `pnpm push:keys -- --write-local`, which writes them to ignored `.env.local` without printing them. Set the same public key, private key, and a monitored `mailto:` subject in the web service and the private push worker. The account page requires the resident to sign in and enable notifications in that browser.

Run `pnpm worker:push` as a private, persistent Railway worker. The sender targets only subscribed, opted-in users in the notice's target area and hazard preference. It records provider acceptance as `sent`; it cannot confirm that a device displayed the notification. Browser push needs a network connection at send and receive time, so it cannot guarantee alerts while the recipient has no network. SMS remains disconnected until a provider and its credentials are selected.

## Railway services

Configure the web service with `DATABASE_URL`, Better Auth secrets, `DEMO_MODE=false`, and all three Web Push VAPID variables. Configure two private worker services using the same Supabase `DATABASE_URL`: `pnpm worker:sachet` and `pnpm worker:push`. Set `SACHET_POLL_SECONDS`, `PUSH_DELIVERY_POLL_SECONDS`, and `PUSH_DELIVERY_BATCH_SIZE` only if their defaults need adjustment. Apply database migrations before the services start. Keep credentials in Railway variables, never in Git.

## Current coverage limits

SACHET provides live official CAP warnings, but it does not provide every local observation. This connector does not currently ingest an AQI station time series, drought or municipal water-supply status, local fire dispatch, or police traffic/protest feed. Do not show fixture readings as current data. Where the official feed has no matching local alert, show that no matching alert was returned and link users to the source. Do not claim an alert can be delivered with zero network availability.

The separately labelled fixture worker is for isolated rehearsals only: `DEMO_MODE=true pnpm worker:once` is not a production or live-data command. Never seed fictional records into the live Supabase database.
