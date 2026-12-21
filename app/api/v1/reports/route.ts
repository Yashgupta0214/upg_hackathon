import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { PoolClient } from "pg";
import { database } from "../../../../lib/db";
import { errorResponse } from "../../../../lib/errors";
import { rateBucket, reportToken, tokenHash } from "../../../../lib/report-security";
const bodySchema = z.object({ category: z.string().trim().min(1).max(64), description: z.string().trim().min(5).max(4000), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180), observed_at: z.string().datetime({ offset: true }).optional(), consent_to_contact: z.boolean().default(false) }).strict();
export const runtime = "nodejs";
export async function POST(request: Request) {
  const key = request.headers.get("Idempotency-Key") ?? "";
  if (!z.string().uuid().safeParse(key).success) return errorResponse(400,"IDEMPOTENCY_KEY_REQUIRED","Provide a UUID Idempotency-Key.");
  const input = bodySchema.safeParse(await request.json().catch(()=>null));
  if (!input.success) return errorResponse(400,"INVALID_REPORT","Report data is invalid.");
  const realIp = request.headers.get("x-real-ip")?.trim();
  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = realIp || forwardedIp || "127.0.0.1";
  const bucketStart = new Date(Math.floor(Date.now()/3600000)*3600000).toISOString();
  let client: PoolClient | undefined;
  try {
    const rateKey = rateBucket(ip,"report");
    const token = reportToken(key);
    client = await database().connect();
    const rate = await client.query(`INSERT INTO api_rate_limits(bucket_key,bucket_start,hits) VALUES($1,$2,1) ON CONFLICT(bucket_key,bucket_start) DO UPDATE SET hits=api_rate_limits.hits+1 RETURNING hits`,[rateKey,bucketStart]);
    if (rate.rows[0].hits > 10) return errorResponse(429,"RATE_LIMITED","Too many reports from this connection. Try again later.");
    await client.query("BEGIN");
    const prior = await client.query(`SELECT r.id, r.report_status FROM incident_reports r WHERE r.client_submission_id=$1`,[key]);
    if (prior.rowCount) {
      const report=prior.rows[0];
      const saved=await client.query(`SELECT 1 FROM report_access_tokens WHERE report_id=$1 AND token_hash=$2 AND expires_at>now()`,[report.id,tokenHash(token)]);
      if (!saved.rowCount) { await client.query("ROLLBACK"); return errorResponse(409,"IDEMPOTENCY_CONFLICT","That idempotency key is already in use."); }
      await client.query("COMMIT"); return NextResponse.json({data:{id:report.id,status:report.report_status},access_token:token},{status:200});
    }
    const incident = await client.query(`INSERT INTO incidents(hazard_type,title,description,geom,status,verification_state,observed_at,created_by) VALUES($1,$2,$3,ST_SetSRID(ST_MakePoint($4,$5),4326)::geography,'reported','unverified',$6,$7) RETURNING id`,[input.data.category,"Community report",input.data.description,input.data.longitude,input.data.latitude,input.data.observed_at ?? null,null]);
    const report=await client.query(`INSERT INTO incident_reports(incident_id,reporter_id,client_submission_id,category,description,geom,observed_at,consent_to_contact) VALUES($1,$2,$3,$4,$5,ST_SetSRID(ST_MakePoint($6,$7),4326)::geography,$8,$9) RETURNING id,report_status`,[incident.rows[0].id,null,key,input.data.category,input.data.description,input.data.longitude,input.data.latitude,input.data.observed_at ?? null,input.data.consent_to_contact]);
    await client.query(`INSERT INTO report_access_tokens(report_id,token_hash,expires_at) VALUES($1,$2,now()+interval '30 days')`,[report.rows[0].id,tokenHash(token)]);
    await client.query(`INSERT INTO audit_events(actor_type,action,entity_type,entity_id,after_state,request_id) VALUES('system','incident.reported','incident',$1,$2::jsonb,$3)`,[incident.rows[0].id,JSON.stringify({report_id:report.rows[0].id,verification_state:"unverified"}),createHash("sha256").update(key).digest("hex")]);
    await client.query("COMMIT");
    return NextResponse.json({data:{id:report.rows[0].id,status:report.rows[0].report_status},access_token:token},{status:201,headers:{"Cache-Control":"no-store"}});
  } catch { await client?.query("ROLLBACK").catch(() => undefined); return errorResponse(503,"SERVICE_UNAVAILABLE","Report submission is temporarily unavailable."); }
  finally { client?.release(); }
}
