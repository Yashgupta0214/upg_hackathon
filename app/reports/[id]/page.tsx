import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, MapPin, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { database } from "../../../lib/db";

export const runtime = "nodejs";

export default async function VerifiedReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) notFound();

  const result = await database().query<{
    id: string;
    category: string;
    description: string;
    observed_at: Date | string | null;
    verified_at: Date | string | null;
    latitude: number | string;
    longitude: number | string;
  }>(
    `SELECT r.id,r.category,r.description,r.observed_at,i.verified_at,
            ST_Y(r.geom::geometry) AS latitude,ST_X(r.geom::geometry) AS longitude
       FROM incident_reports r
       JOIN incidents i ON i.id=r.incident_id
      WHERE r.id=$1 AND r.report_status='verified' AND i.verification_state='verified'`,
    [id],
  );
  if (!result.rowCount) notFound();

  const report = result.rows[0];
  const category = report.category.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  const latitude = Number(report.latitude).toFixed(3);
  const longitude = Number(report.longitude).toFixed(3);
  const mapUrl = `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=14/${latitude}/${longitude}`;
  const date = (value: Date | string | null) => value
    ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })
    : "Not provided";

  return (
    <main className="mx-auto min-h-svh w-full max-w-3xl px-4 py-6 sm:px-7 sm:py-10">
      <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft aria-hidden="true" className="size-4" />Surakshit SOS dashboard</Link>
      <Card className="mt-6 rounded-2xl border-border shadow-none">
        <CardContent className="p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{category} report</h1>
            <Badge variant="outline" className="gap-1 border-emerald-300 bg-emerald-50 text-emerald-900"><ShieldCheck aria-hidden="true" className="size-3.5" />Admin verified</Badge>
          </div>
          <p className="mt-4 whitespace-pre-wrap text-base leading-7">{report.description}</p>
          <dl className="mt-6 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
            <div><dt className="text-xs font-medium text-muted-foreground">Observed at</dt><dd className="mt-1 text-sm">{date(report.observed_at)}</dd></div>
            <div><dt className="text-xs font-medium text-muted-foreground">Reviewed at</dt><dd className="mt-1 text-sm">{date(report.verified_at)}</dd></div>
            <div><dt className="text-xs font-medium text-muted-foreground">Approximate location</dt><dd className="mt-1 text-sm">{latitude}, {longitude}</dd></div>
          </dl>
          <a href={mapUrl} target="_blank" rel="noreferrer" className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary underline underline-offset-4"><MapPin aria-hidden="true" className="size-4" />View approximate location on OpenStreetMap<ExternalLink aria-hidden="true" className="size-3.5" /></a>
          <p className="mt-6 rounded-xl border border-border bg-muted/50 p-4 text-sm leading-6 text-muted-foreground">This is a community report reviewed by a Surakshit SOS administrator. It is not an official agency warning. Follow instructions from the responsible authorities.</p>
          <p className="mt-4 break-all text-xs text-muted-foreground">Report reference: {report.id}</p>
        </CardContent>
      </Card>
    </main>
  );
}
