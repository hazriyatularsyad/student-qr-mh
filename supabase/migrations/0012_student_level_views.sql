-- One students table, split by school level for reading: a computed `jenjang`
-- column plus one view per level. Mirrors levelOf() in src/lib/grade.ts.
create or replace function public.level_of(c text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  clean text := btrim(regexp_replace(coalesce(c, ''), '^\s*kelas\W*', '', 'i'));
  stripped text;
  num text;
  roman text[];
begin
  if clean ~* '^tk[\s-]*[ab]($|[\s\d-])' then return 'TK'; end if;
  stripped := btrim(regexp_replace(clean, '^(sd|smp|sma)\W*', '', 'i'));
  num := substring(stripped from '^(\d+)');
  if num is not null then
    if length(num) > 2 then return null; end if;
    return case
      when num::int between 1 and 6 then 'SD'
      when num::int between 7 and 9 then 'SMP'
      when num::int between 10 and 12 then 'SMA'
    end;
  end if;
  roman := regexp_match(stripped, '^(xii|xi|x|ix|viii|vii)($|[\s-])', 'i');
  if roman is not null then
    return case when upper(roman[1]) in ('VII', 'VIII', 'IX') then 'SMP' else 'SMA' end;
  end if;
  if clean ~* '^tk($|[\s-])' then return 'TK'; end if;
  return null;
end $$;

alter table public.students
  add column jenjang text generated always as (public.level_of(class_name)) stored;
create index students_jenjang_idx on public.students (jenjang);

-- security_invoker: the students RLS (admin only) still decides who sees rows.
create view public.murid_tk  with (security_invoker = true) as select * from public.students where jenjang = 'TK';
create view public.murid_sd  with (security_invoker = true) as select * from public.students where jenjang = 'SD';
create view public.murid_smp with (security_invoker = true) as select * from public.students where jenjang = 'SMP';
create view public.murid_sma with (security_invoker = true) as select * from public.students where jenjang = 'SMA';

-- Read-only: writes go through the students table and the app.
revoke all on public.murid_tk, public.murid_sd, public.murid_smp, public.murid_sma from public, anon, authenticated;
grant select on public.murid_tk, public.murid_sd, public.murid_smp, public.murid_sma to authenticated, service_role;
