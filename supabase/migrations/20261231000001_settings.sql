-- Private settings for the admissions function. Their values are never written in this repository.
create table if not exists admissions.settings (name text primary key, value text not null);
alter table admissions.settings enable row level security;
revoke all on admissions.settings from public;
do $$ begin
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on admissions.settings from anon, authenticated;
  end if;
end $$;
-- Made here at random, so nobody has to see it: it signs every sign-in.
insert into admissions.settings (name, value)
values ('SESSION_SECRET', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) on conflict (name) do nothing;
