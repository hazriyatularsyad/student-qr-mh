begin;
delete from public.pickup_logs; -- hermetic: rolled back at the end
select plan(3);

insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'p1b@test.local'),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admb@test.local');
insert into public.staff (id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'Petugas', 'petugas'),
  ('00000000-0000-0000-0000-0000000000b3', 'Admin', 'superadmin');
insert into public.students (nis, full_name, class_name) values ('T970', 'Murid Hapus', '5-A'), ('T971', 'Murid Tetap', '5-A');
insert into public.guardians (student_nis, full_name, relationship, phone_number, qr_token_hash) values
  ('T970', 'Wali', 'Ibu', '08', 'h970');
insert into public.pickup_logs (student_nis, guardian_id, scanner_id, status)
select 'T970', g.id, '00000000-0000-0000-0000-0000000000b1', 'verified' from public.guardians g where g.student_nis = 'T970';
insert into public.pickup_logs (student_nis, scanner_id, status) values ('T971', '00000000-0000-0000-0000-0000000000b1', 'rejected');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated"}', true);
select lives_ok($$delete from public.students where nis = 'T970'$$, 'admin can delete a student who has history');
reset role;
select is((select count(*)::int from public.pickup_logs where student_nis = 'T970'), 0, 'their history is gone');
select is((select count(*)::int from public.pickup_logs where student_nis = 'T971'), 1, 'other students keep their history');

select * from finish();
rollback;
