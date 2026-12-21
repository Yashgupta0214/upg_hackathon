// Public fields only: original payload and source records stay on the server.
export const columns = `a.id, a.hazard_type, a.headline, a.description, a.instruction,
 a.issuer, a.source_url, a.language, a.severity, a.urgency, a.certainty,
 a.alert_status AS status, a.issued_at, a.effective_at, a.expires_at,
 a.updated_at, CASE WHEN a.geometry IS NULL THEN NULL
 ELSE ST_AsGeoJSON(a.geometry::geometry)::json END AS geometry`;
export const publicFilter = `a.alert_status IN ('active', 'updated')
 AND (a.effective_at IS NULL OR a.effective_at <= now())
 AND (a.expires_at IS NULL OR a.expires_at > now())`;
