-- Learning Allied — Supabase Postgres Fallback Schema
-- Used automatically when Firebase Firestore hits quota limits (resource-exhausted).

create table if not exists public.published_apps (
  slug text primary key,
  app_name text not null,
  owner_uid text not null,
  owner_handle text not null default 'builder',
  code text not null,
  github_repo text not null default '',
  custom_domain text not null default '',
  views bigint not null default 0,
  searchable boolean not null default true,
  is_public boolean not null default true,
  seo_description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_published_apps_owner_uid
  on public.published_apps (owner_uid);

create index if not exists idx_published_apps_searchable_public
  on public.published_apps (is_public, searchable);

create table if not exists public.credit_snapshots (
  uid text primary key,
  plan text not null default 'free',
  credit_month text not null,
  monthly_credits_usd numeric(10,4) not null default 3.0000,
  monthly_tokens_used bigint not null default 0,
  prepaid_credits_usd numeric(10,4) not null default 3.0000,
  promo_bonus_tokens bigint not null default 0,
  signup_bonus_granted boolean not null default true,
  signup_bonus_tokens bigint not null default 300000,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.build_projects (
  id text primary key,
  owner_uid text not null,
  name text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_build_projects_owner_uid
  on public.build_projects (owner_uid);

-- Lock down tables via RLS so only server-side service_role key can read/write directly.
alter table public.published_apps enable row level security;
alter table public.credit_snapshots enable row level security;
alter table public.build_projects enable row level security;

-- Workspace AI Chat fallback tables (used automatically when Firestore hits quota limits)
create table if not exists public.workspace_chats (
  id text primary key,
  uid text not null,
  title text not null default 'New Chat',
  mode text not null default 'general',
  pinned boolean not null default false,
  archived boolean not null default false,
  attached_resource_ids jsonb not null default '[]'::jsonb,
  message_count integer not null default 0,
  linked_plan_id text,
  linked_studio_id text,
  converted_to_research_id text,
  converted_to_plan_id text,
  project_memory jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_workspace_chats_uid_updated
  on public.workspace_chats (uid, updated_at desc);

create table if not exists public.workspace_messages (
  id text primary key,
  chat_id text not null references public.workspace_chats(id) on delete cascade,
  uid text not null,
  role text not null,
  content text not null default '',
  attachments jsonb not null default '[]'::jsonb,
  web_sources jsonb not null default '[]'::jsonb,
  optimized_approach jsonb,
  artifacts jsonb not null default '[]'::jsonb,
  provider text,
  model text,
  created_at timestamptz not null default now()
);

create index if not exists idx_workspace_messages_chat_created
  on public.workspace_messages (chat_id, created_at asc);

alter table public.workspace_chats enable row level security;
alter table public.workspace_messages enable row level security;

-- Atomic view counter helper for /apps/[slug]
create or replace function public.increment_published_app_views(app_slug text)
returns void
language sql
security definer
as $$
  update public.published_apps
  set views = views + 1,
      updated_at = now()
  where slug = app_slug and is_public = true;
$$;
