import { NextResponse } from "next/server";
import { z } from "zod";
import { database } from "../../../../../../lib/db";
import { errorResponse } from "../../../../../../lib/errors";
import { tokenHash } from "../../../../../../lib/report-security";
import { actor } from "../../../../../../lib/authorization";
const inputSchema=z.object({evidence_type:z.enum(["text","official_link"]),note:z.string().trim().min(1).max(2000),external_url:z.string().url().max(2048).optional(),observed_at:z.string().datetime({offset:true}).optional()}).strict();
export const runtime="nodejs";
export async function POST(request:Request,context:{params:Promise<{id:string}>}){
 const {id}=await context.params;if(!z.string().uuid().safeParse(id).success)return errorResponse(400,"INVALID_ID","Invalid report ID.");
 const parsed=inputSchema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return errorResponse(400,"INVALID_EVIDENCE","Evidence data is invalid.");
 if(parsed.data.evidence_type==="official_link"&&!parsed.data.external_url)return errorResponse(400,"URL_REQUIRED","Provide a link for this evidence type.");
 try{
  const user=await actor(request.headers);const token=request.headers.get("Report-Access-Token")??"";if(!user&&!token)return errorResponse(401,"UNAUTHORIZED","Provide the report access token.");
  const client=await database().connect();try{await client.query("BEGIN");const report=await client.query(`SELECT id,incident_id FROM incident_reports r WHERE id=$1 AND (($2::uuid IS NOT NULL AND reporter_id=$2) OR EXISTS(SELECT 1 FROM report_access_tokens t WHERE t.report_id=r.id AND t.token_hash=$3 AND t.expires_at>now())) FOR UPDATE`,[id,user?.id??null,token?tokenHash(token):""]);if(!report.rowCount){await client.query("ROLLBACK");return errorResponse(404,"NOT_FOUND","Report not found.");}await client.query(`INSERT INTO evidence_items(incident_id,report_id,submitted_by,evidence_type,external_url,note,observed_at) VALUES($1,$2,$3,$4,$5,$6,$7)`,[report.rows[0].incident_id,id,user?.id??null,parsed.data.evidence_type,parsed.data.external_url??null,parsed.data.note,parsed.data.observed_at??null]);await client.query(`INSERT INTO audit_events(actor_type,action,entity_type,entity_id,reason) VALUES('system','report.evidence.added','incident_report',$1,'Submitted with scoped report access')`,[id]);await client.query("COMMIT");return NextResponse.json({data:{report_id:id,status:"evidence_added"}},{status:201});}catch(e){await client.query("ROLLBACK");throw e}finally{client.release()}
 }catch{return errorResponse(503,"SERVICE_UNAVAILABLE","Evidence could not be saved.");}
}
