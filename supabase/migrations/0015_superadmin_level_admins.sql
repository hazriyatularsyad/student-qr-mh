-- Superadmin sees every level and manages staff. An admin is bound to one level (TK/SD/SMP/SMA):
-- they see and change only students of that level, may move a student to another level
-- (after which the student leaves their view), and may manage petugas of their level.

alter table public.staff drop constraint staff_role_check;
update public.staff set role = 'superadmin' where role = 'admin' and jenjang is null;
alter table public.staff add constraint staff_role_check check (role in ('petugas', 'admin', 'superadmin'));
alter table public.staff add constraint staff_level_check check (
  (role = 'superadmin' and jenjang is null) or (role = 'admin' and jenjang is not null) or role = 'petugas');

create or replace function public.current_staff_jenjang()
returns text language sql stable security definer set search_path = public as $$
  select jenjang from public.staff where id = auth.uid() and is_active
$$;

-- true for a superadmin, or an admin of exactly this level (a null level is superadmin-only)
create or replace function public.can_manage_level(p_level text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where id = auth.uid() and is_active
    and (role = 'superadmin' or (role = 'admin' and jenjang = p_level)))
$$;

create or replace function public.student_level(p_nis text)
returns text language sql stable security definer set search_path = public as $$
  select jenjang from public.students where nis = p_nis
$$;

revoke all on function public.current_staff_jenjang() from public, anon;
revoke all on function public.can_manage_level(text) from public, anon;
revoke all on function public.student_level(text) from public, anon;
grant execute on function public.current_staff_jenjang() to authenticated;
grant execute on function public.can_manage_level(text) to authenticated;
grant execute on function public.student_level(text) to authenticated;

create or replace function public._require_admin()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.current_staff_role(), '') not in ('admin', 'superadmin') then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;
end;
$$;

create or replace function public._require_student(p_nis text)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage_level(public.student_level(p_nis)) then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public._require_student(text) from public, anon, authenticated;

-- staff: own row; superadmin everything; a level admin reads and edits petugas of their level
drop policy staff_select on public.staff;
drop policy staff_admin_write on public.staff;
create policy staff_select on public.staff for select to authenticated using (
  id = auth.uid() or public.current_staff_role() = 'superadmin'
  or (public.current_staff_role() = 'admin' and role = 'petugas' and jenjang = public.current_staff_jenjang()));
create policy staff_super_write on public.staff for all to authenticated
  using (public.current_staff_role() = 'superadmin')
  with check (public.current_staff_role() = 'superadmin');
create policy staff_level_update on public.staff for update to authenticated
  using (public.current_staff_role() = 'admin' and role = 'petugas' and jenjang = public.current_staff_jenjang())
  with check (public.current_staff_role() = 'admin' and role = 'petugas' and jenjang = public.current_staff_jenjang());

-- students: only rows of the admin's level; an update may move the row to another level
drop policy students_admin on public.students;
create policy students_select on public.students for select to authenticated using (public.can_manage_level(jenjang));
create policy students_insert on public.students for insert to authenticated with check (public.can_manage_level(jenjang));
create policy students_update on public.students for update to authenticated
  using (public.can_manage_level(jenjang))
  with check (coalesce(public.current_staff_role(), '') in ('admin', 'superadmin'));
create policy students_delete on public.students for delete to authenticated using (public.can_manage_level(jenjang));

-- guardians and their QR tokens follow their student's level
drop policy guardians_admin on public.guardians;
create policy guardians_admin on public.guardians for all to authenticated
  using (public.can_manage_level(public.student_level(student_nis)))
  with check (public.can_manage_level(public.student_level(student_nis)));
drop policy qr_tokens_admin_read on public.guardian_qr_tokens;
create policy qr_tokens_admin_read on public.guardian_qr_tokens for select to authenticated using (
  public.can_manage_level(public.student_level((select g.student_nis from public.guardians g where g.id = guardian_id))));

-- photos are stored as <nis>.jpg
drop policy photos_admin_write on storage.objects;
create policy photos_admin_write on storage.objects for all to authenticated
  using (bucket_id = 'student-photos' and public.can_manage_level(public.student_level(split_part(name, '.', 1))))
  with check (bucket_id = 'student-photos' and public.can_manage_level(public.student_level(split_part(name, '.', 1))));

create or replace function public.issue_qr(p_nis text, p_full_name text, p_relationship text, p_phone text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform public._require_admin();
  perform public._require_student(p_nis);
  if not exists (select 1 from public.students where nis = p_nis) then
    raise exception 'Murid tidak ditemukan' using errcode = 'P0002';
  end if;
  return public._new_token_for(p_nis, p_full_name, p_relationship, p_phone);
end;
$$;

create or replace function public.revoke_qr(p_nis text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public._require_admin();
  perform public._require_student(p_nis);
  update public.guardians set is_active = false, updated_at = now() where student_nis = p_nis;
  delete from public.guardian_qr_tokens where guardian_id in (select id from public.guardians where student_nis = p_nis);
end;
$$;

create or replace function public.import_students(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row jsonb;
  v_i int := 0;
  v_errors jsonb := '[]'::jsonb;
  v_issued jsonb := '[]'::jsonb;
  v_seen text[] := '{}';
  v_nis text;
  v_field text;
  v_token text;
begin
  perform public._require_admin();

  -- validate everything first: all or nothing
  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_i := v_i + 1;
    foreach v_field in array array['nis','nama_murid','kelas','nama_wali','hubungan','no_hp'] loop
      if nullif(trim(coalesce(v_row->>v_field, '')), '') is null then
        v_errors := v_errors || jsonb_build_object('row', v_i, 'message', 'Kolom ' || v_field || ' wajib diisi.');
      end if;
    end loop;
    v_nis := trim(coalesce(v_row->>'nis', ''));
    if v_nis <> '' then
      if v_nis = any (v_seen) then
        v_errors := v_errors || jsonb_build_object('row', v_i, 'message', 'NIS ' || v_nis || ' dobel di file.');
      end if;
      v_seen := v_seen || v_nis;
      -- a level admin may update (and move) students of their level, and add students to it
      if exists (select 1 from public.students where nis = v_nis) then
        if not public.can_manage_level(public.student_level(v_nis)) then
          v_errors := v_errors || jsonb_build_object('row', v_i, 'message', 'NIS ' || v_nis || ' milik jenjang lain.');
        end if;
      elsif not public.can_manage_level(public.level_of(trim(coalesce(v_row->>'kelas', '')))) then
        v_errors := v_errors || jsonb_build_object('row', v_i, 'message', 'Kelas ' || coalesce(v_row->>'kelas', '') || ' bukan jenjang Anda.');
      end if;
    end if;
  end loop;
  if jsonb_array_length(v_errors) > 0 then
    return jsonb_build_object('ok', false, 'errors', v_errors);
  end if;

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_nis := trim(v_row->>'nis');
    insert into public.students (nis, full_name, nickname, class_name)
    values (v_nis, trim(v_row->>'nama_murid'), nullif(trim(coalesce(v_row->>'panggilan', '')), ''), trim(v_row->>'kelas'))
    on conflict (nis) do update set
      full_name = excluded.full_name, nickname = excluded.nickname,
      class_name = excluded.class_name, updated_at = now();

    if exists (select 1 from public.guardians where student_nis = v_nis) then
      update public.guardians set
        full_name = trim(v_row->>'nama_wali'), relationship = trim(v_row->>'hubungan'),
        phone_number = trim(v_row->>'no_hp'), updated_at = now()
      where student_nis = v_nis;
    else
      v_token := public._new_token_for(v_nis, trim(v_row->>'nama_wali'), trim(v_row->>'hubungan'), trim(v_row->>'no_hp'));
      v_issued := v_issued || jsonb_build_object(
        'nis', v_nis, 'student_name', trim(v_row->>'nama_murid'),
        'class_name', trim(v_row->>'kelas'), 'token', v_token);
    end if;
  end loop;

  return jsonb_build_object('ok', true, 'issued', v_issued);
end;
$$;

create or replace function public.list_pickup_logs(
  p_date date default null,
  p_status text default null,
  p_class text default null,
  p_q text default null,
  p_date_to date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role text := public.current_staff_role();
  v_result jsonb;
  v_level text;
begin
  if v_role is null then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;
  if v_role = 'petugas' then
    p_date := public.jakarta_today();
    p_date_to := null;
  end if;
  v_level := public.current_staff_jenjang(); -- null for superadmin and unlocked petugas

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.scanned_at desc), '[]'::jsonb)
  into v_result
  from (
    select l.id, l.scanned_at, l.status, l.student_nis,
           s.full_name as student_name, s.class_name,
           g.full_name as guardian_name, g.relationship,
           sc.full_name as scanner_name,
           l.substitute_name, l.substitute_status, l.notes
    from public.pickup_logs l
    left join public.students s on s.nis = l.student_nis
    left join public.guardians g on g.id = l.guardian_id
    left join public.staff sc on sc.id = l.scanner_id
    where (p_date is null or l.pickup_date >= p_date)
      and (p_date is null or l.pickup_date <= coalesce(p_date_to, p_date))
      and (p_date_to is null or l.pickup_date <= p_date_to)
      and (v_level is null or s.jenjang = v_level or sc.jenjang = v_level)
      and (p_status is null or l.status = p_status)
      and (p_class is null or s.class_name = p_class)
      and (p_q is null or s.full_name ilike '%' || p_q || '%' or s.nis ilike '%' || p_q || '%')
    order by l.scanned_at desc
    limit 5000
  ) t;
  return v_result;
end;
$$;



revoke all on function public.issue_qr(text, text, text, text) from public, anon;
revoke all on function public.revoke_qr(text) from public, anon;
revoke all on function public.import_students(jsonb) from public, anon;
revoke all on function public.list_pickup_logs(date, text, text, text, date) from public, anon;
grant execute on function public.issue_qr(text, text, text, text) to authenticated;
grant execute on function public.revoke_qr(text) to authenticated;
grant execute on function public.import_students(jsonb) to authenticated;
grant execute on function public.list_pickup_logs(date, text, text, text, date) to authenticated;

-- Editing a student goes through here: a plain UPDATE that moves a row out of the admin's
-- level is refused by RLS (Postgres re-checks the read policy on the new row).
create or replace function public.update_student(p_nis text, p_full_name text, p_nickname text, p_class_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  perform public._require_student(p_nis);
  update public.students set full_name = p_full_name, nickname = p_nickname, class_name = p_class_name, updated_at = now()
  where nis = p_nis;
end;
$$;
revoke all on function public.update_student(text, text, text, text) from public, anon;
grant execute on function public.update_student(text, text, text, text) to authenticated;
