# SafeSOS demo data

The seed creates fictional test alerts for Delhi and Nashik, two fictional nearby resources, example observations, approved demo guidance, source records, and a demo source. Nothing here describes current conditions or real services. Source links use the reserved `example.test` domain.

## Run safely

Use an isolated local database, apply migrations, then opt into demo mode for the seed:

```powershell
$env:DEMO_MODE = "true"
pnpm seed:demo
```

Set `DEMO_MODE=true` in the local web environment when you want the demo `test` alerts shown in the public alert list, dashboard, and map. Keep it `false` in production. The seed refuses to run unless demo mode is explicitly enabled and uses fixed IDs so repeat runs update the same records rather than multiplying demo rows.

To restore the production-like local view, set `DEMO_MODE=false` and restart the web service. Demo alerts remain in the database as test records; the API filter hides them.
