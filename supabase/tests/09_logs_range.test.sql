begin;
delete from public.pickup_logs; -- hermetic: rolled back at the end
select plan(5);

insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'p1@test.local'),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'adm@test.local');
insert into public.staff (id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'Petugas Satu', 'petugas'),
  ('00000000-0000-0000-0000-0000000000a3', 'Admin', 'superadmin');
insert into public.students (nis, full_name, class_name) values ('T960', 'Murid Rentang', '5-A');
insert into public.pickup_logs (student_nis, scanner_id, status, pickup_date)
select 'T960', '00000000-0000-0000-0000-0000000000a1', 'rejected', d::date
from generate_series('2026-11-01'::date, '2026-11-05'::date, '1 day') d;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
select is(jsonb_array_length(public.list_pickup_logs('2026-11-02', p_date_to => '2026-11-04')), 3, 'range includes both ends');
select is(jsonb_array_length(public.list_pickup_logs('2026-11-03')), 1, 'a single date still works');
select is(jsonb_array_length(public.list_pickup_logs(p_date_to => '2026-11-02')), 2, 'only an end date reads everything up to it');
select is(jsonb_array_length(public.list_pickup_logs()), 5, 'no dates reads everything');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is(jsonb_array_length(public.list_pickup_logs('2026-11-01', p_date_to => '2026-11-05')), 0, 'petugas stays locked to today');

reset role;
select * from finish();
rollback;
