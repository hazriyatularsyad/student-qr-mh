-- Guardian (wali) accounts: login with NIS + PIN, see and reset their own QR.
-- Accounts are created by the guardian-accounts Edge Function (admin only).

alter table public.guardians
  add column user_id uuid unique references auth.users(id) on delete set null;

-- Staff role first; otherwise 'wali' for a guardian of an active student. A guardian whose QR
-- the school revoked can still sign in, to read why; reset_my_qr refuses them.
create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select role::text from public.staff where id = auth.uid() and is_active),
    (select 'wali' from public.guardians g join public.students s on s.nis = g.student_nis
      where g.user_id = auth.uid() and s.is_active limit 1)
  )
$$;
revoke all on function public.current_app_role() from public, anon;
grant execute on function public.current_app_role() to authenticated;

create or replace function public.my_qr()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v jsonb;
begin
  select jsonb_build_object(
    'nis', s.nis, 'student_name', s.full_name, 'class_name', s.class_name,
    'guardian_name', g.full_name, 'is_active', g.is_active,
    'token', case when g.is_active then t.token end)
  into v
  from public.guardians g
  join public.students s on s.nis = g.student_nis
  left join public.guardian_qr_tokens t on t.guardian_id = g.id
  where g.user_id = auth.uid() and s.is_active;
  if v is null then raise exception 'not a guardian' using errcode = '42501'; end if;
  return v;
end;
$$;
revoke all on function public.my_qr() from public, anon;
grant execute on function public.my_qr() to authenticated;

create or replace function public.reset_my_qr()
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token text := encode(gen_random_bytes(32), 'hex');
  v_gid uuid;
  v_active boolean;
begin
  select g.id, g.is_active into v_gid, v_active
  from public.guardians g join public.students s on s.nis = g.student_nis
  where g.user_id = auth.uid() and s.is_active;
  if v_gid is null then raise exception 'not a guardian' using errcode = '42501'; end if;
  -- A QR the school revoked stays revoked: only an admin can reissue it.
  if not v_active then raise exception 'qr revoked by school' using errcode = '42501'; end if;

  update public.guardians
     set qr_token_hash = encode(digest(v_token, 'sha256'), 'hex'), qr_issued_at = now(), updated_at = now()
   where id = v_gid;
  insert into public.guardian_qr_tokens (guardian_id, token) values (v_gid, v_token)
  on conflict (guardian_id) do update set token = excluded.token, created_at = now();
  return v_token;
end;
$$;
revoke all on function public.reset_my_qr() from public, anon;
grant execute on function public.reset_my_qr() to authenticated;

-- The guardian-accounts Edge Function reads targets and links accounts with the service role.
grant select on public.students to service_role;
grant select, update (user_id) on public.guardians to service_role;
