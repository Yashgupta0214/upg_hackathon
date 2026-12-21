import type {
  AvailabilityReportForReview,
  ResourceForReview,
  ReviewSignal,
} from "./types.js";

const CONFLICT_WINDOW_MS = 24 * 60 * 60 * 1000;

export function findReviewSignals(input: {
  resources: ResourceForReview[];
  reports: AvailabilityReportForReview[];
  now: Date;
}): ReviewSignal[] {
  const signals: ReviewSignal[] = [];

  for (const resource of input.resources) {
    const lastVerified = resource.lastVerifiedAt ? Date.parse(resource.lastVerifiedAt) : Number.NaN;
    const intervalMinutes = Number.isFinite(resource.verificationIntervalMinutes)
      ? Math.max(0, resource.verificationIntervalMinutes)
      : 0;
    const intervalMs = intervalMinutes * 60 * 1000;
    const isStale =
      !Number.isFinite(lastVerified) ||
      lastVerified > input.now.getTime() ||
      input.now.getTime() - lastVerified > intervalMs;

    if (isStale) {
      signals.push({
        kind: "resource_stale",
        resourceId: resource.id,
        resourceName: resource.name,
        reason: resource.lastVerifiedAt
          ? `Last checked ${resource.lastVerifiedAt}; the verification interval is ${resource.verificationIntervalMinutes} minutes.`
          : "This resource has no recorded verification time.",
        evidenceIds: [],
      });
    }

    const recentReports = input.reports.filter((report) => {
      const observedAt = Date.parse(report.observedAt);
      return (
        report.resourceId === resource.id &&
        report.verificationState !== "rejected" &&
        Number.isFinite(observedAt) &&
        observedAt <= input.now.getTime() &&
        input.now.getTime() - observedAt <= CONFLICT_WINDOW_MS
      );
    });
    const availabilityValues = new Set([
      ...(resource.availability === "unknown" ? [] : [resource.availability]),
      ...recentReports.map((report) => report.proposedAvailability),
    ]);

    if (availabilityValues.size > 1) {
      signals.push({
        kind: "resource_conflict",
        resourceId: resource.id,
        resourceName: resource.name,
        reason: "Recent community reports disagree about this resource's availability. Confirm it with a human verifier before updating residents.",
        evidenceIds: recentReports.map((report) => report.id),
      });
    }
  }

  return signals;
}
