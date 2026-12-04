begin;
alter table public.crm_zernio_history_jobs
 add column if not exists conversation_cursor_history text[] not null default '{}',
 add column if not exists message_cursor_history text[] not null default '{}';
commit;
