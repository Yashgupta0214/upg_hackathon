## 9. Database schema

Use PostgreSQL with PostGIS for geographic queries. All timestamps are `timestamptz` in UTC. Store language tags using BCP 47 where possible. Enable row-level security for user-owned records. High-risk status transitions should be performed through server-side functions or a trusted backend, not directly from the browser.

### 9.1 Core identity and location tables

```sql
create table app_users (
  id uuid primary key,
  display_name text,
  phone_e164 text unique,
  email citext unique,
  preferred_language text not null default 'en-IN',
  role text not null default 'resident'
    check (role in ('resident','verifier','coordinator','admin','authority')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table saved_locations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references app_users(id) on delete cascade,
  label text not null,
  locality text,
  district text,
  state text,
  country_code char(2) not null default 'IN',
  geom geography(point,4326) not null,
  geocode_source text,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

create table notification_preferences (
  user_id uuid primary key references app_users(id) on delete cascade,
  web_push_enabled boolean not null default false,
  sms_enabled boolean not null default false,
  hazard_types text[] not null default '{}',
  quiet_hours_start time,
  quiet_hours_end time,
  updated_at timestamptz not null default now()
);

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app_users(id) on delete cascade,
  endpoint text not null unique,
  p256dh_key text not null,
  auth_key text not null,
  created_at timestamptz not null default now(),
  last_success_at timestamptz
);
```

### 9.2 Source and alert tables

```sql
create table data_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  source_type text not null check (source_type in ('api','cap_feed','rss','web_page','manual','community')),
  base_url text,
  authority_name text,
  enabled boolean not null default true,
  polling_interval_seconds integer,
  terms_url text,
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  health_status text not null default 'unknown'
    check (health_status in ('healthy','degraded','failed','unknown')),
  created_at timestamptz not null default now()
);

create table source_records (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references data_sources(id),
  external_id text,
  payload_hash text not null,
  raw_payload jsonb not null,
  fetched_at timestamptz not null default now(),
  published_at timestamptz,
  parser_version text,
  parse_status text not null check (parse_status in ('parsed','partial','failed')),
  parse_error text,
  unique(source_id, payload_hash)
);

create table alerts (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references data_sources(id),
  source_record_id uuid references source_records(id),
  external_alert_id text,
  hazard_type text not null,
  event_name text not null,
  headline text not null,
  description text,
  instruction text,
  issuer text,
  source_url text,
  language text not null default 'en-IN',
  severity text check (severity in ('unknown','minor','moderate','severe','extreme')),
  urgency text check (urgency in ('unknown','future','expected','immediate','past')),
  certainty text check (certainty in ('unknown','unlikely','possible','likely','observed')),
  source_status text,
  message_type text,
  alert_status text not null default 'active'
    check (alert_status in ('draft','pending_review','active','updated','cancelled','expired','test','exercise')),
  issued_at timestamptz,
  effective_at timestamptz,
  onset_at timestamptz,
  expires_at timestamptz,
  geometry geography(multipolygon,4326),
  replaces_alert_id uuid references alerts(id),
  original_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(source_id, external_alert_id)
);

create index alerts_geometry_idx on alerts using gist(geometry);
create index alerts_status_expiry_idx on alerts(alert_status, expires_at);
```

### 9.3 Incident, verification and task tables

```sql
create table incidents (
  id uuid primary key default gen_random_uuid(),
  hazard_type text not null,
  title text not null,
  description text,
  geom geography(point,4326) not null,
  affected_area geography(multipolygon,4326),
  status text not null default 'reported'
    check (status in ('reported','under_review','verified','assigned','in_progress','resolved','rejected','expired')),
  verification_state text not null default 'unverified'
    check (verification_state in ('unverified','under_review','verified','conflicting','rejected')),
  severity text,
  observed_at timestamptz,
  first_reported_at timestamptz not null default now(),
  last_reported_at timestamptz not null default now(),
  verified_at timestamptz,
  resolved_at timestamptz,
  canonical_incident_id uuid references incidents(id),
  created_by uuid references app_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index incidents_geom_idx on incidents using gist(geom);
create index incidents_area_idx on incidents using gist(affected_area);
create index incidents_status_idx on incidents(status, hazard_type, observed_at);

create table incident_reports (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid references incidents(id),
  reporter_id uuid references app_users(id) on delete set null,
  client_submission_id uuid not null unique,
  category text not null,
  description text not null,
  geom geography(point,4326) not null,
  observed_at timestamptz,
  submitted_at timestamptz not null default now(),
  report_status text not null default 'submitted'
    check (report_status in ('submitted','under_review','verified','rejected','merged','resolved')),
  consent_to_contact boolean not null default false,
  created_at timestamptz not null default now()
);

create table evidence_items (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid references incidents(id) on delete cascade,
  report_id uuid references incident_reports(id) on delete cascade,
  submitted_by uuid references app_users(id) on delete set null,
  evidence_type text not null check (evidence_type in ('text','image','video','official_link','field_check')),
  storage_key text,
  external_url text,
  note text,
  observed_at timestamptz,
  created_at timestamptz not null default now()
);

create table verification_tasks (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid references incidents(id) on delete cascade,
  resource_id uuid,
  assigned_to uuid references app_users(id),
  created_by uuid references app_users(id),
  assigned_role text,
  task_type text not null,
  prompt text not null,
  status text not null default 'open'
    check (status in ('open','accepted','submitted','reviewed','cancelled','expired')),
  due_at timestamptz,
  response jsonb,
  submitted_at timestamptz,
  reviewed_by uuid references app_users(id),
  reviewed_at timestamptz,
  review_decision text check (review_decision in ('confirmed','not_confirmed','conflicting','unable_to_check')),
  review_reason text,
  created_at timestamptz not null default now()
);

create index verification_tasks_queue_idx on verification_tasks(status, due_at, assigned_to);
```

### 9.4 Resources and safety guidance

```sql
create table resources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  resource_type text not null,
  address text,
  geom geography(point,4326) not null,
  phone text,
  operating_hours jsonb,
  availability text not null default 'unknown'
    check (availability in ('available','unavailable','limited','unknown','needs_recheck')),
  availability_note text,
  last_verified_at timestamptz,
  verification_interval_minutes integer,
  verified_by uuid references app_users(id),
  authoritative_source_id uuid references data_sources(id),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index resources_geom_idx on resources using gist(geom);
create index resources_type_availability_idx on resources(resource_type, availability);

alter table verification_tasks add constraint verification_task_resource_fk
  foreign key (resource_id) references resources(id);

create table guidance_articles (
  id uuid primary key default gen_random_uuid(),
  hazard_type text not null,
  phase text not null check (phase in ('before','during','after','everyday')),
  language text not null,
  title text not null,
  body_md text not null,
  source_name text not null,
  source_url text not null,
  reviewed_at timestamptz,
  version integer not null default 1,
  status text not null default 'draft' check (status in ('draft','approved','retired')),
  approved_by uuid references app_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(hazard_type, phase, language, version)
);
```

### 9.5 Notices, delivery and audit

```sql
create table notices (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid references alerts(id),
  incident_id uuid references incidents(id),
  notice_type text not null,
  language text not null,
  title text not null,
  body text not null,
  target_geometry geography(multipolygon,4326),
  target_user_ids uuid[],
  status text not null default 'draft'
    check (status in ('draft','pending_approval','approved','queued','published','rejected','cancelled','expired')),
  is_test boolean not null default false,
  source_summary jsonb not null default '[]',
  expires_at timestamptz,
  created_by uuid references app_users(id),
  approved_by uuid references app_users(id),
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references notices(id) on delete cascade,
  user_id uuid references app_users(id) on delete set null,
  channel text not null check (channel in ('in_app','web_push','sms','email','voice')),
  destination_hash text,
  provider_message_id text,
  idempotency_key text not null unique,
  status text not null default 'queued'
    check (status in ('queued','sent','delivered','failed','acknowledged','expired')),
  attempt_count integer not null default 0,
  last_attempt_at timestamptz,
  delivered_at timestamptz,
  error_code text,
  created_at timestamptz not null default now()
);

create table audit_events (
  id bigserial primary key,
  actor_user_id uuid references app_users(id) on delete set null,
  actor_type text not null check (actor_type in ('user','admin','authority','agent','system')),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before_state jsonb,
  after_state jsonb,
  reason text,
  request_id text,
  created_at timestamptz not null default now()
);
```

### 9.6 Agent runs and daily observations

```sql
create table agent_runs (
  id uuid primary key default gen_random_uuid(),
  agent_name text not null,
  trigger_type text not null,
  trigger_id uuid,
  status text not null check (status in ('running','completed','failed','needs_human')),
  input_refs jsonb not null default '[]',
  output_summary text,
  proposed_actions jsonb not null default '[]',
  model_provider text,
  model_name text,
  prompt_version text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  error_code text
);

create table observations (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references data_sources(id),
  location geography(point,4326),
  metric text not null,
  value_numeric double precision,
  value_text text,
  unit text,
  category text,
  observed_at timestamptz not null,
  fetched_at timestamptz not null default now(),
  source_record_id uuid references source_records(id),
  metadata jsonb not null default '{}'
);

create index observations_location_idx on observations using gist(location);
create index observations_metric_time_idx on observations(metric, observed_at desc);
```

Sensitive payload fields must be minimized. Keep phone numbers and precise user locations out of general analytics and AI prompts unless strictly required and consented. Configure retention and deletion policies before launch.
