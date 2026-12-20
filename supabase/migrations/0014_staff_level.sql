-- One petugas account per level (TK/SD/SMP/SMA). A locked petugas sees only the logs of
-- their level; a scan of a student from another level is still accepted but warned and noted.

alter table public.staff add column jenjang text check (jenjang in ('TK', 'SD', 'SMP', 'SMA'));

-- Warning text for the scanning petugas, or null when the level matches or the petugas is unlocked.
create or replace function public._level_warning(s public.students)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select 'Murid ' || coalesce(s.jenjang, 'tanpa jenjang') || ' dipindai di gerbang ' || st.jenjang
  from public.staff st
  where st.id = auth.uid() and st.jenjang is not null and s.jenjang is distinct from st.jenjang
$$;
revoke all on function public._level_warning(public.students) from public, anon, authenticated;

create or replace function public.check_pickup(p_token text, p_device_info jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_scanner uuid := public._scanner_id();
  v_g public.guardians;
  v_s public.students;
  v_prev record;
  v_count int := 0;
  v_max constant int := 3;
begin
  select * into v_g from public.guardians
  where qr_token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') and is_active;
  if v_g.id is not null then
    select * into v_s from public.students where nis = v_g.student_nis and is_active;
  end if;

  if v_g.id is null or v_s.nis is null then
    insert into public.pickup_logs (student_nis, guardian_id, scanner_id, status, notes, device_info)
    values (v_g.student_nis, v_g.id, v_scanner, 'rejected', 'QR tidak valid', p_device_info);
    return jsonb_build_object('status', 'rejected',
      'message', 'QR Code tidak valid, dicabut, atau murid nonaktif.');
  end if;

  select count(*)::int into v_count
  from public.pickup_logs
  where student_nis = v_s.nis and pickup_date = public.jakarta_today() and status = 'verified';

  if v_count >= v_max then
    select l.scanned_at, st.full_name as scanner_name into v_prev
    from public.pickup_logs l join public.staff st on st.id = l.scanner_id
    where l.student_nis = v_s.nis and l.pickup_date = public.jakarta_today() and l.status = 'verified'
    order by l.scanned_at desc
    limit 1;

    insert into public.pickup_logs (student_nis, guardian_id, scanner_id, status, notes, device_info)
    values (v_s.nis, v_g.id, v_scanner, 'duplicate', 'Batas pemindaian harian (3x) tercapai', p_device_info);
    return jsonb_build_object('status', 'duplicate',
      'message', 'Murid ini sudah mencapai batas 3 kali scan hari ini.',
      'scan_count', v_count,
      'max_scans', v_max,
      'previous_scanned_at', v_prev.scanned_at,
      'previous_scanner_name', v_prev.scanner_name,
      'student', public._student_json(v_s, false));
  end if;

  return jsonb_build_object('status', 'ready',
    'message', 'Siap dikonfirmasi.',
    'scan_count', v_count,
    'max_scans', v_max,
    'student', public._student_json(v_s, true),
    'guardian', jsonb_build_object('full_name', v_g.full_name, 'relationship', v_g.relationship),
    'warning', public._level_warning(v_s));
end;
$$;

create or replace function public.confirm_pickup(
  p_token text,
  p_substitute_name text default null,
  p_substitute_status text default null,
  p_device_info jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_scanner uuid := public._scanner_id();
  v_name text := nullif(trim(p_substitute_name), '');
  v_status text := nullif(trim(p_substitute_status), '');
  v_g public.guardians;
  v_s public.students;
  v_prev record;
  v_log_id uuid;
  v_at timestamptz;
  v_count int := 0;
  v_max constant int := 3;
begin
  if (v_name is null) <> (v_status is null) then
    return jsonb_build_object('status', 'rejected', 'message', 'Data penjemput pengganti tidak lengkap.');
  end if;

  select * into v_g from public.guardians
  where qr_token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') and is_active;
  if v_g.id is not null then
    select * into v_s from public.students where nis = v_g.student_nis and is_active for update;
  end if;
  if v_g.id is null or v_s.nis is null then
    insert into public.pickup_logs (student_nis, guardian_id, scanner_id, status, notes, device_info)
    values (v_g.student_nis, v_g.id, v_scanner, 'rejected', 'QR tidak valid', p_device_info);
    return jsonb_build_object('status', 'rejected',
      'message', 'QR Code tidak valid, dicabut, atau murid nonaktif.');
  end if;

  select count(*)::int into v_count
  from public.pickup_logs
  where student_nis = v_s.nis and pickup_date = public.jakarta_today() and status = 'verified';

  if v_count >= v_max then
    select l.scanned_at, st.full_name as scanner_name into v_prev
    from public.pickup_logs l join public.staff st on st.id = l.scanner_id
    where l.student_nis = v_s.nis and l.pickup_date = public.jakarta_today() and l.status = 'verified'
    order by l.scanned_at desc
    limit 1;

    insert into public.pickup_logs (student_nis, guardian_id, scanner_id, status, notes, device_info)
    values (v_s.nis, v_g.id, v_scanner, 'duplicate', 'Batas pemindaian harian (3x) tercapai', p_device_info);
    return jsonb_build_object('status', 'duplicate',
      'message', 'Murid ini sudah mencapai batas 3 kali scan hari ini.',
      'scan_count', v_count,
      'max_scans', v_max,
      'previous_scanned_at', v_prev.scanned_at,
      'previous_scanner_name', v_prev.scanner_name,
      'student', public._student_json(v_s, false));
  end if;

  begin
    insert into public.pickup_logs
      (student_nis, guardian_id, scanner_id, status, substitute_name, substitute_status, notes, device_info)
    values (v_s.nis, v_g.id, v_scanner, 'verified', v_name, v_status, public._level_warning(v_s), p_device_info)
    returning id, scanned_at into v_log_id, v_at;
  exception when unique_violation then
    select l.scanned_at, st.full_name as scanner_name into v_prev
    from public.pickup_logs l join public.staff st on st.id = l.scanner_id
    where l.student_nis = v_s.nis and l.pickup_date = public.jakarta_today() and l.status = 'verified'
    order by l.scanned_at desc
    limit 1;
    insert into public.pickup_logs (student_nis, guardian_id, scanner_id, status, notes, device_info)
    values (v_s.nis, v_g.id, v_scanner, 'duplicate', 'Batas pemindaian harian (3x) tercapai', p_device_info);
    return jsonb_build_object('status', 'duplicate',
      'message', 'Murid ini sudah mencapai batas 3 kali scan hari ini.',
      'scan_count', v_max,
      'max_scans', v_max,
      'previous_scanned_at', v_prev.scanned_at,
      'previous_scanner_name', v_prev.scanner_name,
      'student', public._student_json(v_s, false));
  end;

  return jsonb_build_object('status', 'verified',
    'message', 'Verifikasi berhasil.',
    'log_id', v_log_id,
    'scanned_at', v_at,
    'scan_count', v_count + 1,
    'max_scans', v_max,
    'student', public._student_json(v_s, true),
    'guardian', jsonb_build_object('full_name', v_g.full_name, 'relationship', v_g.relationship),
    'warning', public._level_warning(v_s));
end;
$$;

revoke all on function public.check_pickup(text, jsonb) from public, anon;
revoke all on function public.confirm_pickup(text, text, text, jsonb) from public, anon;
grant execute on function public.check_pickup(text, jsonb) to authenticated;
grant execute on function public.confirm_pickup(text, text, text, jsonb) to authenticated;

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
    select jenjang into v_level from public.staff where id = auth.uid();
  end if;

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


revoke all on function public.list_pickup_logs(date, text, text, text, date) from public, anon;
grant execute on function public.list_pickup_logs(date, text, text, text, date) to authenticated;
