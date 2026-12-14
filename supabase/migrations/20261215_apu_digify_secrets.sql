create table public.apu_digify_secrets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  ciphertext text not null check (ciphertext like 'v1.%'),
  credential_revision uuid not null default gen_random_uuid(),
  session_ciphertext text,
  session_verified_at timestamptz,
  session_expires_at timestamptz,
  revoked_at timestamptz,
  updated_at timestamptz not null default now(),
  verified_artifact_present boolean generated always as (session_ciphertext is not null) stored,
  check (session_ciphertext is null or (
    session_ciphertext like 'v1.%'
    and session_verified_at is not null and session_expires_at is not null
    and session_expires_at > session_verified_at
  ))
);
alter table public.apu_digify_secrets enable row level security;
revoke all on public.apu_digify_secrets from public, anon, authenticated;
grant select, insert, update on public.apu_digify_secrets to service_role;
