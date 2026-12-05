-- Multi-tenant organization workspaces, RBAC, MFA policy, cross-device revisions,
-- connector auth grants, transmittals with durable receipts, expiring download links,
-- and immutable cross-org activity logs (A-01..09, A-11, B-06, I-11, V-05..07, V-14, Z-06).

create table if not exists public.ws_orgs (
  id text primary key,
  name text not null,
  require_mfa boolean not null default false,
  sso_provider text,
  created_at timestamptz not null default now()
);

create table if not exists public.ws_users (
  id text primary key,
  org_id text not null references public.ws_orgs(id) on delete cascade,
  email text not null unique,
  display_name text not null,
  password_salt text not null,
  password_hash text not null,
  role text not null check (role in ('owner', 'admin', 'engineer', 'estimator', 'viewer', 'guest')),
  team text not null default 'General',
  mfa_secret text,
  mfa_enabled boolean not null default false,
  mfa_reenroll_required boolean not null default false,
  recovery_codes_json text not null default '[]',
  offboarded_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.ws_sessions (
  token_hash text primary key,
  user_id text not null references public.ws_users(id) on delete cascade,
  org_id text not null references public.ws_orgs(id) on delete cascade,
  mfa_verified boolean not null default false,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.ws_invitations (
  token_hash text primary key,
  org_id text not null references public.ws_orgs(id) on delete cascade,
  email text not null,
  invited_role text not null check (invited_role in ('admin', 'engineer', 'estimator', 'viewer', 'guest')),
  team text not null default 'General',
  invited_by text not null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_user_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.ws_projects (
  id text primary key,
  org_id text not null references public.ws_orgs(id) on delete cascade,
  name text not null,
  revision integer not null default 1 check (revision >= 1),
  payload_json text not null,
  payload_sha256 text not null,
  restricted_rates_json text not null default '[]',
  engineering_approved_by text,
  engineering_approved_by_name text,
  engineering_approved_at timestamptz,
  created_by text not null,
  created_by_name text not null,
  updated_by text not null,
  updated_by_name text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.ws_project_revisions (
  id text primary key,
  project_id text not null references public.ws_projects(id) on delete cascade,
  org_id text not null references public.ws_orgs(id) on delete cascade,
  revision integer not null check (revision >= 1),
  payload_json text not null,
  payload_sha256 text not null,
  author_user_id text not null,
  author_display_name text not null,
  device_label text not null default 'web',
  created_at timestamptz not null default now(),
  unique (project_id, revision)
);

create table if not exists public.ws_guest_shares (
  id text primary key,
  org_id text not null references public.ws_orgs(id) on delete cascade,
  project_id text not null references public.ws_projects(id) on delete cascade,
  guest_user_id text not null references public.ws_users(id) on delete cascade,
  package_name text not null,
  package_content text not null,
  granted_by text not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.ws_connectors (
  id text primary key,
  org_id text not null references public.ws_orgs(id) on delete cascade,
  user_id text not null references public.ws_users(id) on delete cascade,
  provider text not null,
  scopes_json text not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.ws_transmittals (
  id text primary key,
  org_id text not null references public.ws_orgs(id) on delete cascade,
  project_id text not null references public.ws_projects(id) on delete cascade,
  subject text not null,
  package_name text not null,
  package_content text not null,
  package_sha256 text not null,
  recipients_json text not null,
  status text not null check (status in ('draft', 'sent')),
  receipt_id text,
  receipt_sha256 text,
  sent_by text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.ws_download_links (
  token_hash text primary key,
  org_id text not null references public.ws_orgs(id) on delete cascade,
  transmittal_id text references public.ws_transmittals(id) on delete set null,
  project_id text not null references public.ws_projects(id) on delete cascade,
  package_name text not null,
  package_content text not null,
  package_sha256 text not null,
  created_by text not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  download_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.ws_activity_logs (
  id text primary key,
  actor_user_id text not null,
  actor_org_id text not null,
  target_org_id text not null,
  resource_type text not null,
  resource_id text not null,
  action text not null,
  outcome text not null check (outcome in ('allow', 'deny')),
  detail text not null,
  created_at timestamptz not null default now()
);
