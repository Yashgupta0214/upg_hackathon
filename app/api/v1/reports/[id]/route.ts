import { NextResponse } from "next/server";
import { z } from "zod";
import { database } from "../../../../../lib/db";
import { errorResponse } from "../../../../../lib/errors";
import { tokenHash } from "../../../../../lib/report-security";
import { actor } from "../../../../../lib/authorization";
export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const {id}=await context.params; if(!z.string().uuid().safeParse(id).success) return errorResponse(400,"INVALID_ID","Invalid report ID.");
  try {
    const user=await actor(request.headers); const token=request.headers.get("Report-Access-Token") ?? "";
    const privileged = user && ["coordinator", "admin", "authority"].includes(user.role);
    if(!user && !token) return errorResponse(401,"UNAUTHORIZED","Provide the report access token.");
    const result=await database().query(`SELECT r.id,r.report_status,r.category,r.description,r.submitted_at,r.observed_at,i.verification_state,i.status AS incident_status FROM incident_reports r JOIN incidents i ON i.id=r.incident_id WHERE r.id=$1 AND ($4::boolean OR ($2::uuid IS NOT NULL AND r.reporter_id=$2) OR EXISTS(SELECT 1 FROM report_access_tokens t WHERE t.report_id=r.id AND t.token_hash=$3 AND t.expires_at>now()))`,[id,user?.id ?? null,token ? tokenHash(token) : "",Boolean(privileged)]);
    if(!result.rowCount) return errorResponse(404,"NOT_FOUND","Report not found.");
    return NextResponse.json({data:result.rows[0]},{headers:{"Cache-Control":"no-store"}});
  } catch { return errorResponse(503,"SERVICE_UNAVAILABLE","Report status is temporarily unavailable."); }
}
