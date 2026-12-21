import { NextResponse } from "next/server";
import { database } from "../../../../../lib/db";
import { columns, publicFilter } from "../../../../../lib/alerts";
import { errorResponse } from "../../../../../lib/errors";
import { alertId } from "../../../../../packages/contracts/alerts";
export const runtime = "nodejs";
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!alertId.safeParse(id).success) return errorResponse(400, "INVALID_ID", "Invalid alert ID.");
  try {
    const result = await database().query(`SELECT ${columns} FROM alerts a WHERE a.id = $1 AND ${publicFilter}`, [id]);
    if (!result.rowCount) return errorResponse(404, "NOT_FOUND", "Alert not found.");
    return NextResponse.json({ data: result.rows[0] }, { headers: { "Cache-Control": "no-store" } });
  } catch { return errorResponse(503, "DATABASE_UNAVAILABLE", "Alerts are temporarily unavailable."); }
}
