-- Enable Row Level Security on all SafeSOS application tables in public.
-- Do NOT use FORCE ROW LEVEL SECURITY so table owners (postgres/safesos) keep
-- full access while Supabase anon/authenticated PostgREST roles are blocked by default.
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'app_users',
    'saved_locations',
    'notification_preferences',
    'push_subscriptions',
    'data_sources',
    'source_records',
    'alerts',
    'incidents',
    'incident_reports',
    'evidence_items',
    'verification_tasks',
    'resources',
    'guidance_articles',
    'notices',
    'notification_deliveries',
    'audit_events',
    'agent_runs',
    'observations',
    'user',
    'session',
    'account',
    'verification',
    'auth_user_links',
    'report_access_tokens',
    'api_rate_limits'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    END IF;
  END LOOP;
END $$;
