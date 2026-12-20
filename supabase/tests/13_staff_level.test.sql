begin;
delete from public.pickup_logs;
select plan(8);

insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'sd@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tk@test.local'),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'free@test.local');
insert into public.staff (id, full_name, role, jenjang) values
  ('00000000-0000-0000-0000-0000000000b1', 'Petugas SD', 'petugas', 'SD'),
  ('00000000-0000-0000-0000-0000000000b2', 'Petugas TK', 'petugas', 'TK'),
  ('00000000-0000-0000-0000-0000000000b3', 'Petugas bebas', 'petugas', null);
insert into public.students (nis, full_name, class_name) values ('S1', 'Anak SD', '3-A'), ('T1', 'Anak TK', 'TK-A');
insert into public.guardians (id, student_nis, full_name, relationship, phone_number, qr_token_hash, is_active) values
  ('00000000-0000-0000-0000-0000000000c1', 'S1', 'Wali S', 'Ibu', '081', encode(extensions.digest('tokS', 'sha256'), 'hex'), true),
  ('00000000-0000-0000-0000-0000000000c2', 'T1', 'Wali T', 'Ibu', '082', encode(extensions.digest('tokT', 'sha256'), 'hex'), true);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select is((public.check_pickup('tokS'))->>'warning', null, 'same level: no warning');
select is((public.check_pickup('tokT'))->>'warning', 'Murid TK dipindai di gerbang SD', 'other level: warned');
select is((public.confirm_pickup('tokT'))->>'status', 'verified', 'other level is still accepted');
select is((public.confirm_pickup('tokS'))->>'status', 'verified', 'own level accepted');
select is(jsonb_array_length(public.list_pickup_logs()), 2, 'SD petugas sees both scans they made');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select is(jsonb_array_length(public.list_pickup_logs()), 1, 'TK petugas sees only the TK student scan');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated"}', true);
select is(jsonb_array_length(public.list_pickup_logs()), 2, 'unlocked petugas sees all');
select is((public.check_pickup('tokT'))->>'warning', null, 'unlocked petugas is never warned');
reset role;

select * from finish();
