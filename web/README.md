# SafeSOS web app

## Run locally

From this folder:

```powershell
npm run dev
```

Open `http://localhost:3000`. The dashboard uses synthetic replay data and a decorative neighborhood illustration. It is not connected to live feeds or a reporting backend.

## Person 1 web experience

- `/` is the responsive resident dashboard with a location selector, daily briefing, monitoring chart, alert details, and map/list views.
- `/reports` shows this browser's report queue and submission state.
- `/verifier` and `/admin` are clearly marked workflow previews. Their actions do not update server records or publish notices.
- English, Hindi, and Marathi scaffolding is available from the dashboard language selector.
- In production, the service worker caches the dashboard shell and illustration. Reports are stored in IndexedDB with client idempotency keys and retry against `POST /api/v1/reports`; they remain queued until an API response confirms receipt.

To exercise the service worker locally, run a production build and start it with `npm run start`. The development server skips service worker registration to keep hot reload reliable.

## Main shared UI

- `src/components/safe-ui.tsx` — source/trust badges, demo notice, and section headings
- `src/components/alert-card.tsx` — source and community alert presentation
- `src/components/resource-row.tsx` — resource availability and freshness
- `src/components/report-sheet.tsx` — report form prototype
- `src/components/ui/` — shadcn/ui primitives

The Next.js app uses the App Router, TypeScript, Tailwind CSS, and shadcn/ui.
