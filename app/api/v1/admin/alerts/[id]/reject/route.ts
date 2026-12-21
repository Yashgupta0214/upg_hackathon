import { handleNoticeAction } from "../../../../../../../lib/notice-workflow";
export const runtime = "nodejs";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleNoticeAction(request, context, "reject");
}
