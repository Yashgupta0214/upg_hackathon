import pg from "pg";

if (process.env.DEMO_MODE !== "true") {
  throw new Error("Refusing demo seed: set DEMO_MODE=true in the environment explicitly.");
}
if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL before seeding demo data.");

// Entirely fictional records for local demos. Never use these as live safety advice.
const ids = {
  source: "d0000000-0000-4000-8000-000000000001",
  recordHeat: "d0000000-0000-4000-8000-000000000011",
  recordWater: "d0000000-0000-4000-8000-000000000012",
  alertHeat: "d0000000-0000-4000-8000-000000000021",
  alertWater: "d0000000-0000-4000-8000-000000000022",
  cooling: "d0000000-0000-4000-8000-000000000031",
  water: "d0000000-0000-4000-8000-000000000032",
  heatGuidance: "d0000000-0000-4000-8000-000000000041",
  observationHeat: "d0000000-0000-4000-8000-000000000051",
  observationWater: "d0000000-0000-4000-8000-000000000052",
};
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query(
    `INSERT INTO data_sources(id,name,source_type,base_url,authority_name,enabled,health_status)
     VALUES($1,'DEMO ONLY — fictional SafeSOS practice source','manual','https://example.test/safesos-demo','SafeSOS fictional demo',true,'healthy')
     ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,enabled=true,health_status='healthy'`, [ids.source],
  );
  const records = [
    [ids.recordHeat, "demo-heat-001", "demo-heat-v1", { demo: true, notice: "Fictional heat practice alert" }],
    [ids.recordWater, "demo-water-001", "demo-water-v1", { demo: true, notice: "Fictional water practice alert" }],
  ];
  for (const [id, external, hash, payload] of records) {
    await client.query(
      `INSERT INTO source_records(id,source_id,external_id,payload_hash,raw_payload,parser_version,parse_status)
       VALUES($1,$2,$3,$4,$5::jsonb,'demo-v1','parsed')
       ON CONFLICT(id) DO UPDATE SET raw_payload=EXCLUDED.raw_payload,parse_status='parsed'`,
      [id, ids.source, external, hash, JSON.stringify(payload)],
    );
  }
  const alerts = [
    [ids.alertHeat, ids.recordHeat, "demo-heat-001", "heat", "DEMO — Heat practice notice", "Fictional heat scenario for testing only. Not a real warning.", "Drink water, move to shade, and check on neighbors (demo instructions only).", 77.2090, 28.6139],
    [ids.alertWater, ids.recordWater, "demo-water-001", "water_scarcity", "DEMO — Water supply practice notice", "Fictional water scenario for testing only. Not a real warning.", "Check official local sources before acting (demo instructions only).", 73.7898, 19.9975],
  ];
  for (const [id, recordId, external, hazard, headline, description, instruction, lon, lat] of alerts) {
    await client.query(
      `INSERT INTO alerts(id,source_id,source_record_id,external_alert_id,hazard_type,event_name,headline,description,instruction,issuer,source_url,language,severity,urgency,certainty,alert_status,issued_at,effective_at,expires_at,geometry,original_payload)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'SafeSOS fictional demo','https://example.test/safesos-demo','en-IN','moderate','expected','possible','test',now(),now(),now()+interval '7 days',ST_Multi(ST_Buffer(ST_SetSRID(ST_MakePoint($10,$11),4326)::geography,1500)::geometry)::geography,$12::jsonb)
       ON CONFLICT(id) DO UPDATE SET headline=EXCLUDED.headline,description=EXCLUDED.description,instruction=EXCLUDED.instruction,alert_status='test',expires_at=now()+interval '7 days',updated_at=now()`,
      [id, ids.source, recordId, external, hazard, `DEMO ${hazard} practice`, headline, description, instruction, lon, lat, JSON.stringify({ demo: true, clearly_fictional: true })],
    );
  }
  const resources = [
    [ids.cooling, "DEMO — Cooling point (fictional)", "cooling_center", "Practice resource only; not a real service", 77.2095, 28.6144],
    [ids.water, "DEMO — Water point (fictional)", "water_point", "Practice resource only; verify real availability locally", 73.7902, 19.9979],
  ];
  for (const [id, name, type, note, lon, lat] of resources) {
    await client.query(
      `INSERT INTO resources(id,name,resource_type,address,geom,availability,availability_note,last_verified_at,verification_interval_minutes,authoritative_source_id,is_active)
       VALUES($1,$2,$3,'Fictional demo location',ST_SetSRID(ST_MakePoint($4,$5),4326)::geography,'unknown',$6,now(),60,$7,true)
       ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,availability='unknown',availability_note=EXCLUDED.availability_note,updated_at=now()`,
      [id, name, type, lon, lat, note, ids.source],
    );
  }
  await client.query(
    `INSERT INTO observations(id,source_id,location,metric,value_numeric,value_text,unit,category,observed_at,source_record_id,metadata)
     VALUES($1,$3,ST_SetSRID(ST_MakePoint(77.2090,28.6139),4326)::geography,'demo_heat_index',39,'39','°C','DEMO ONLY',now(),$4,'{"demo":true,"fictional":true}'::jsonb),
           ($2,$3,ST_SetSRID(ST_MakePoint(73.7898,19.9975),4326)::geography,'demo_water_status',NULL,'practice supply scenario',NULL,'DEMO ONLY',now(),$5,'{"demo":true,"fictional":true}'::jsonb)
     ON CONFLICT(id) DO UPDATE SET value_text=EXCLUDED.value_text,observed_at=now(),metadata=EXCLUDED.metadata`, [ids.observationHeat, ids.observationWater, ids.source, ids.recordHeat, ids.recordWater],
  );
  await client.query(
    `INSERT INTO guidance_articles(id,hazard_type,phase,language,title,body_md,source_name,source_url,reviewed_at,version,status)
     VALUES($1,'heat','everyday','en-IN','DEMO — Heat safety guidance (practice only)','This is fictional demonstration content. For real emergencies follow official local authority instructions.','SafeSOS fictional demo','https://example.test/safesos-demo',now(),1,'approved')
     ON CONFLICT(id) DO UPDATE SET title=EXCLUDED.title,body_md=EXCLUDED.body_md,status='approved',updated_at=now()`, [ids.heatGuidance],
  );
  await client.query("COMMIT");
  console.log("Seeded clearly labeled fictional SafeSOS demo data.");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
