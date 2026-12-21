"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getQueuedReports, saveReportLocally, syncQueuedReports, type QueuedReport } from "@/lib/offline-queue";
import { translations, type Language } from "@/lib/translations";

export function ReportSheet({
  open,
  onOpenChange,
  areaLabel,
  language,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  areaLabel: string;
  language: Language;
}) {
  const [submitted, setSubmitted] = useState<{ report: QueuedReport; queued: boolean; offline: boolean } | null>(null);
  const [category, setCategory] = useState("other");
  const [error, setError] = useState("");
  const copy = translations[language];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const formData = new FormData(event.currentTarget);
    const observed = new Date(String(formData.get("observedAt")));
    try {
      const report = await saveReportLocally({
        category,
        description: String(formData.get("description") ?? ""),
        location: String(formData.get("location") ?? ""),
        observedAt: observed.toISOString(),
      });
      const offline = !navigator.onLine;
      if (!offline) await syncQueuedReports();
      const current = offline ? report : (await getQueuedReports()).find((item) => item.clientSubmissionId === report.clientSubmissionId);
      setSubmitted({ report: current ?? report, queued: offline || current?.status !== "submitted", offline });
    } catch {
      setError("This browser could not save the report locally. Keep this form open and try again.");
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          setSubmitted(null);
          setError("");
        }
        onOpenChange(nextOpen);
      }}
    >
      <SheetContent side="right" className="w-full gap-0 sm:max-w-lg">
        <SheetHeader className="border-b px-5 py-5">
          <SheetTitle className="text-xl">{copy.reportTitle}</SheetTitle>
          <SheetDescription className="max-w-sm leading-6">
            {copy.reportDescription}
          </SheetDescription>
        </SheetHeader>
        {submitted ? (
          <div className="flex flex-1 flex-col items-start justify-center px-6 py-10" aria-live="polite">
            <span className="flex size-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-900">
              <CheckCircle2 aria-hidden="true" className="size-6" />
            </span>
            <h3 className="mt-4 text-lg font-semibold">{copy.submittedTitle}</h3>
            <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
              {submitted.offline ? copy.queuedOffline : submitted.queued ? copy.queuedOnline : copy.submittedOnline}
            </p>
            <div className="mt-4 rounded-xl border border-border bg-background p-3 text-sm">
              <div className="text-xs text-muted-foreground">{copy.reportId}</div>
              <code className="mt-1 block break-all text-xs">{submitted.report.clientSubmissionId}</code>
              <div className="mt-2 font-medium">{submitted.queued ? copy.queuedStatus : copy.submittedStatus}</div>
            </div>
            <Button className="mt-6" variant="outline" onClick={() => onOpenChange(false)}>
              {copy.close}
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="space-y-5 overflow-y-auto px-5 py-5">
              <div className="space-y-2">
                <Label htmlFor="report-category">{copy.reportCategory}</Label>
                <Select value={category} onValueChange={(value) => { if (value) setCategory(value); }}>
                  <SelectTrigger id="report-category" aria-label={copy.reportCategory} className="h-10 w-full bg-background"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="heat">Heat</SelectItem>
                    <SelectItem value="flood">Flooding</SelectItem>
                    <SelectItem value="air_quality">Air quality</SelectItem>
                    <SelectItem value="water_shortage">Water supply</SelectItem>
                    <SelectItem value="traffic">Traffic</SelectItem>
                    <SelectItem value="fire">Fire</SelectItem>
                    <SelectItem value="public_safety">Public safety</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="report-location">{copy.reportLocation}</Label>
                <Input
                  id="report-location"
                  name="location"
                  autoComplete="off"
                  defaultValue={areaLabel}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="report-observed">{copy.observedTime}</Label>
                <Input id="report-observed" name="observedAt" type="datetime-local" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="report-details">{copy.reportDetails}</Label>
                <Textarea
                  id="report-details"
                  name="description"
                  autoComplete="off"
                  placeholder="Share the details that could help someone verify it…"
                  className="min-h-28 resize-y"
                  required
                />
              </div>
              <p className="text-xs leading-5 text-muted-foreground">{copy.reportPrivacy}</p>
              {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            </div>
            <SheetFooter className="border-t px-5 py-4">
              <Button type="submit" className="w-full sm:w-auto">
                <Send aria-hidden="true" />
                {copy.saveReport}
              </Button>
            </SheetFooter>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
}
