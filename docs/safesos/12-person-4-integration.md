# Person 4 demo integration

The worker imports a labelled CAP replay, IMD temperature fixture and CPCB AQI fixture into the SafeSOS database. The Nashik warning has an exercise boundary. The readings include their stations and source links. All fixture records are fictional.

## Run locally

Use Node 24.24.0, pnpm 12.30.1 and a dedicated PostGIS database. Set `DATABASE_URL` and the web app secrets in `.env.local`. Set `DEMO_MODE=true` for the worker and the demo web app.

```powershell
docker compose up -d db
node --env-file=.env.local scripts/migrate.mjs
pnpm worker:once
pnpm dev:worker
```

`worker:once` exits with an error if any enabled fixture fails. `dev:worker` polls every 300 seconds by default. Change the interval with `WORKER_POLL_SECONDS`. An unchanged fixture keeps its original exercise timestamps and record identity across polls. To start a new exercise, use a fresh demo database. To check polling, sign in with an admin or authority account and open `/admin/source-health` or `/api/v1/admin/source-health`.

## Rehearsal checklist

1. Confirm that all three sources show a successful poll.
2. Open the dashboard API around Nashik at latitude 20.0 and longitude 73.79. Check the labelled heatwave and temperature. Check the AQI near latitude 28.614 and longitude 77.209 in Delhi.
3. Use a test notice, target a synthetic resident, and have a coordinator approve it through the normal review workflow. Enable the resident's preference for the channel under test.
4. Run `pnpm worker:demo-delivery web_push NOTICE_ID USER_ID` or substitute `sms`. Each command records a simulation in the audit trail. A repeat produces the same simulated result without a second audit event. The notice stays approved.

Run `pnpm test:worker` for fixture validation. Set `SAFESOS_WORKER_TEST_DB` to a migrated disposable database to include the ingestion, geographic coverage, source failure, and notification tests.

## Map and locality handoff

Call `/api/v1/locations/search?kind=locality&q=Nashik` to find a demo locality center, then request `/api/v1/map/features` for the map bounds. The local catalog covers Nashik and Delhi. The default location search still looks up resources. The demo locality catalog requires `DEMO_MODE=true`.

Read `/api/v1/map/config` for the public tile template, visible attribution text and attribution link. The default OpenStreetMap tiles are for interactive viewing. Use normal browser caching and referrer behavior, and keep tile prefetch out of the offline workflow. Set all three `MAP_TILE_*` variables together to use a different public tile provider. Keep provider secrets out of these values. [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/)

## Railway staging handoff

Use a private worker service in the SafeSOS Railway project with start command `pnpm dev:worker`. Configure `DATABASE_URL` with the staging PostGIS service, use Node 24.24.0, and set `DEMO_MODE=true`. Apply migrations before starting the web and worker processes. The source-health panel reads the shared database and the worker logs one status per source.

Keep production and exercise databases separate. Live feed access, production Web Push and SMS credentials, and a production geocoder are deployment handoffs. The fixture geographies use PostGIS and can be rendered by the existing map features API. Optional Google News discovery belongs in the admin review workflow as an unverified lead.
