-- Everything the admissions module stores, except the document files.
-- Only the admissions function can reach it: there are no rules that let a browser in.
create schema if not exists admissions;
revoke all on schema admissions from public;
create table if not exists admissions.records (
  key text primary key,
  data jsonb not null,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);
create index if not exists records_key_prefix on admissions.records (key text_pattern_ops);
alter table admissions.records enable row level security;
revoke all on all tables in schema admissions from public;
do $$ begin
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on schema admissions from anon, authenticated;
    revoke all on all tables in schema admissions from anon, authenticated;
  end if;
  -- A private place for document files. 4 MB each, pictures and PDF only.
  if exists (select from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('admission-documents', 'admission-documents', false, 4194304, array['image/jpeg', 'image/png', 'application/pdf'])
    on conflict (id) do nothing;
  end if;
end $$;
