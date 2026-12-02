-- Allow up to 3 verified QR scans per student per Jakarta day (resets automatically next day).

drop index if exists public.uniq_verified_pickup_per_day;

create index if not exists idx_verified_pickup_per_day
  on public.pickup_logs (student_nis, pickup_date)
  where status = 'verified';

create or replace function public._enforce_max_verified_pickups_per_day()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  if new.status = 'verified' and new.student_nis is not null then
    select count(*) into v_count
    from public.pickup_logs
    where student_nis = new.student_nis
      and pickup_date = new.pickup_date
      and status = 'verified';
    if v_count >= 3 then
      raise exception 'Batas pemindaian harian (3x) sudah tercapai.'
        using errcode = '23505';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public._enforce_max_verified_pickups_per_day() from public, anon, authenticated;

drop trigger if exists trg_max_verified_pickups_per_day on public.pickup_logs;
create trigger trg_max_verified_pickups_per_day
  before insert on public.pickup_logs
  for each row execute function public._enforce_max_verified_pickups_per_day();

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
    'guardian', jsonb_build_object('full_name', v_g.full_name, 'relationship', v_g.relationship));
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
      (student_nis, guardian_id, scanner_id, status, substitute_name, substitute_status, device_info)
    values (v_s.nis, v_g.id, v_scanner, 'verified', v_name, v_status, p_device_info)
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
    'guardian', jsonb_build_object('full_name', v_g.full_name, 'relationship', v_g.relationship));
end;
$$;

revoke all on function public.check_pickup(text, jsonb) from public, anon;
revoke all on function public.confirm_pickup(text, text, text, jsonb) from public, anon;
grant execute on function public.check_pickup(text, jsonb) to authenticated;
grant execute on function public.confirm_pickup(text, text, text, jsonb) to authenticated;
