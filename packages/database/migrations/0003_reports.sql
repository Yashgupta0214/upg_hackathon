CREATE TABLE report_access_tokens (report_id uuid PRIMARY KEY REFERENCES incident_reports(id) ON DELETE CASCADE, token_hash text NOT NULL UNIQUE, expires_at timestamptz NOT NULL);
CREATE TABLE api_rate_limits (bucket_key text NOT NULL, bucket_start timestamptz NOT NULL, hits integer NOT NULL CHECK (hits > 0), PRIMARY KEY(bucket_key,bucket_start));
