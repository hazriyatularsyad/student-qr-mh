-- Admin report reads a date range: p_date is the start, p_date_to the end (null = only p_date).
-- Petugas stay locked to today. Limit raised so a month of logs is not cut off.

drop function public.list_pickup_logs(date, text, text, text);

create function public.list_pickup_logs(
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
begin
  if v_role is null then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;
  if v_role = 'petugas' then
    p_date := public.jakarta_today();
    p_date_to := null;
  end if;

  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.scanned_at desc), '[]'::jsonb)
  into v_result
  from (
    select l.id, l.scanned_at, l.status, l.student_nis,
           s.full_name as student_name, s.class_name,
           g.full_name as guardian_name, g.relationship,
           sc.full_name as scanner_name,
           l.substitute_name, l.substitute_status
    from public.pickup_logs l
    left join public.students s on s.nis = l.student_nis
    left join public.guardians g on g.id = l.guardian_id
    left join public.staff sc on sc.id = l.scanner_id
    where (p_date is null or l.pickup_date >= p_date)
      and (p_date is null or l.pickup_date <= coalesce(p_date_to, p_date))
      and (p_date_to is null or l.pickup_date <= p_date_to)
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
