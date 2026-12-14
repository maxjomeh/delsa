create table public.apu_digify_secrets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  ciphertext text not null check (ciphertext like 'v1.%'),
  updated_at timestamptz not null default now()
);
alter table public.apu_digify_secrets enable row level security;
revoke all on public.apu_digify_secrets from public, anon, authenticated;
grant select, insert, update on public.apu_digify_secrets to service_role;
