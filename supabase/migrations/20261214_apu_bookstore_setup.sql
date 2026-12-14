create table public.apu_customer_setup (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  industry text not null check (industry in ('bookstore')),
  platform text not null check (platform in ('digify', 'wordpress', 'delsa_builder')),
  sources text[] not null check (
    cardinality(sources) = 0 or (array_ndims(sources) = 1 and cardinality(sources) between 1 and 2
    and sources <@ array['qoqnoos', 'gostaresh']::text[]
    and (cardinality(sources) = 1 or sources[array_lower(sources, 1)] <> sources[array_upper(sources, 1)]))
  ),
  source_url text check (source_url is null or (char_length(source_url) <= 500 and source_url ~* '^https://[a-z0-9.-]+\\.[a-z0-9-]+(:[0-9]+)?([/?#][^[:space:]]*)?

alter table public.apu_customer_setup enable row level security;
revoke all on public.apu_customer_setup from anon, authenticated;
grant select, insert, update on public.apu_customer_setup to authenticated;

create policy apu_customer_setup_read_own on public.apu_customer_setup
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.has_active_apu()));

create policy apu_customer_setup_create_own on public.apu_customer_setup
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.has_active_apu()));

create policy apu_customer_setup_update_own on public.apu_customer_setup
  for update to authenticated
  using (user_id = (select auth.uid()) and (select public.has_active_apu()))
  with check (user_id = (select auth.uid()) and (select public.has_active_apu()));
)),
  check (cardinality(sources) > 0 or source_url is not null)
);

alter table public.apu_customer_setup enable row level security;
revoke all on public.apu_customer_setup from anon, authenticated;
grant select, insert, update on public.apu_customer_setup to authenticated;

create policy apu_customer_setup_read_own on public.apu_customer_setup
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.has_active_apu()));

create policy apu_customer_setup_create_own on public.apu_customer_setup
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.has_active_apu()));

create policy apu_customer_setup_update_own on public.apu_customer_setup
  for update to authenticated
  using (user_id = (select auth.uid()) and (select public.has_active_apu()))
  with check (user_id = (select auth.uid()) and (select public.has_active_apu()));
