import type { AlertForSummary, AlertSummary } from "./types.js";

/**
 * Produces a lossless, source-attributed summary envelope. It intentionally
 * does not ask a language model to reinterpret official severity or guidance.
 */
export function summarizeOfficialAlert(alert: AlertForSummary): AlertSummary {
  return {
    alertId: alert.id,
    headline: alert.headline,
    ...(alert.description ? { details: alert.description } : {}),
    ...(alert.instruction ? { instruction: alert.instruction } : {}),
    issuer: alert.issuer,
    ...(alert.sourceUrl ? { sourceUrl: alert.sourceUrl } : {}),
    ...(alert.severity ? { severity: alert.severity } : {}),
    ...(alert.urgency ? { urgency: alert.urgency } : {}),
    ...(alert.certainty ? { certainty: alert.certainty } : {}),
    ...(alert.issuedAt ? { issuedAt: alert.issuedAt } : {}),
    ...(alert.effectiveAt ? { effectiveAt: alert.effectiveAt } : {}),
    ...(alert.expiresAt ? { expiresAt: alert.expiresAt } : {}),
    ...(alert.affectedArea ? { affectedArea: alert.affectedArea } : {}),
    status: alert.status,
    label: "official alert summary",
  };
}
