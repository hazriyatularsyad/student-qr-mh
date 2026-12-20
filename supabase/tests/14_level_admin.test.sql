begin;
select plan(21);

insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'super@test.local'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'adminsd@test.local'),
  ('00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'petsd@test.local'),
  ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pettk@test.local');
insert into public.staff (id, full_name, role, jenjang) values
  ('00000000-0000-0000-0000-0000000000d1', 'Super', 'superadmin', null),
  ('00000000-0000-0000-0000-0000000000d2', 'Admin SD', 'admin', 'SD'),
  ('00000000-0000-0000-0000-0000000000d3', 'Petugas SD', 'petugas', 'SD'),
  ('00000000-0000-0000-0000-0000000000d4', 'Petugas TK', 'petugas', 'TK');
insert into public.students (nis, full_name, class_name) values ('M1', 'Murid SD', '6-A'), ('M2', 'Murid TK', 'TK-B'), ('M3', 'Murid SD dua', '2-A');
insert into public.guardians (student_nis, full_name, relationship, phone_number, qr_token_hash) values
  ('M1', 'Wali M1', 'Ibu', '081', 'h1'), ('M2', 'Wali M2', 'Ibu', '082', 'h2');

select throws_ok($$insert into public.staff (id, full_name, role) values ('00000000-0000-0000-0000-0000000000d4', 'x', 'admin')$$, '23514', null, 'an admin must have a level');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated"}', true);
select is((select count(*)::int from public.students), 2, 'level admin sees only their level');
select is((select count(*)::int from public.students where nis = 'M2'), 0, 'level admin cannot see another level');
select is((select count(*)::int from public.guardians), 1, 'level admin sees only guardians of their level');
update public.students set full_name = 'diubah' where nis = 'M2';
reset role;
select is((select full_name from public.students where nis = 'M2'), 'Murid TK', 'level admin cannot change another level');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated"}', true);
select throws_ok($$insert into public.students (nis, full_name, class_name) values ('M9', 'x', 'TK-A')$$, '42501', null, 'level admin cannot add a student to another level');
select lives_ok($$insert into public.students (nis, full_name, class_name) values ('M8', 'y', '3-C')$$, 'level admin adds to their level');
select lives_ok($$select public.update_student('M1', 'Murid SD', null, '7-A')$$, 'level admin moves a student to another level');
select is((select count(*)::int from public.students where nis = 'M1'), 0, 'the moved student leaves their view');
select throws_ok($$select public.update_student('M2', 'x', null, '1-A')$$, '42501', null, 'level admin cannot edit another level through the RPC');
select throws_ok($$select public.revoke_qr('M2')$$, '42501', null, 'level admin cannot revoke another level''s QR');
select is((public.import_students('[{"nis":"M2","nama_murid":"a","kelas":"TK-B","nama_wali":"b","hubungan":"c","no_hp":"1"}]'::jsonb))->>'ok', 'false', 'import refuses a student of another level');
select is((public.import_students('[{"nis":"M3","nama_murid":"a","kelas":"9-A","nama_wali":"b","hubungan":"c","no_hp":"1"}]'::jsonb))->>'ok', 'true', 'import may move a student of their level');
select is((select count(*)::int from public.staff), 2, 'level admin sees self and petugas of their level');
update public.staff set is_active = false where id = '00000000-0000-0000-0000-0000000000d4';
select throws_ok($$update public.staff set jenjang = 'TK' where id = '00000000-0000-0000-0000-0000000000d3'$$, '42501', null, 'level admin cannot move a petugas out of their level');
select lives_ok($$update public.staff set is_active = false where id = '00000000-0000-0000-0000-0000000000d3'$$, 'level admin can deactivate their petugas');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
select is((select count(*)::int from public.students), 4, 'superadmin sees every level');
select is((select count(*)::int from public.staff), 4, 'superadmin sees all staff');
select lives_ok($$select public.revoke_qr('M2')$$, 'superadmin revokes any QR');
reset role;
select is((select is_active from public.staff where id = '00000000-0000-0000-0000-0000000000d4'), true, 'petugas of another level untouched');
select is((select jenjang from public.students where nis = 'M1'), 'SMP', 'move landed in SMP');

select * from finish();
