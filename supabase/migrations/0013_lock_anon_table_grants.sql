-- Self-hosted Supabase auto-grants anon and authenticated full rights on every
-- new table in `public` (cloud does not). RLS still blocked them, but the intended
-- design is two layers: no table rights for visitors, and RLS for logged-in users.

-- Visitors without a login: no direct table or sequence access at all.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from anon;

-- Logged-in users: only what 0002/0007 intended (staff, students, guardians: CRUD;
-- guardian_qr_tokens: read; pickup_logs: nothing, the RPCs read it as definer).
revoke all on public.pickup_logs from authenticated;
revoke all on public.guardian_qr_tokens from authenticated;
grant select on public.guardian_qr_tokens to authenticated;
revoke truncate, references, trigger on public.staff, public.students, public.guardians from authenticated;

-- Tables created later must opt in to access, not get it by default.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon;
do $$ begin
  alter default privileges for role supabase_admin in schema public revoke all on tables from anon, authenticated;
  alter default privileges for role supabase_admin in schema public revoke all on sequences from anon, authenticated;
  alter default privileges for role supabase_admin in schema public revoke execute on functions from anon;
exception when insufficient_privilege or undefined_object then null; -- not allowed or no such role: ignore
end $$;
