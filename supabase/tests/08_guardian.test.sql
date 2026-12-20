begin;
delete from public.pickup_logs;
delete from public.guardian_qr_tokens; -- hermetic: rolled back at the end
select plan(14);

insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'p1@test.local'),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'adm@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 't950@wali.test'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 't951@wali.test');
insert into public.staff (id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'Petugas Satu', 'petugas'),
  ('00000000-0000-0000-0000-0000000000a3', 'Admin', 'superadmin');
insert into public.students (nis, full_name, class_name) values ('T950', 'Murid Wali', '2-A'), ('T951', 'Murid Lain', '2-B');

-- admin issues both QRs, then the accounts are linked (as the Edge Function does)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
create temp table t_tok (nis text, tok text);
grant all on t_tok to authenticated;
insert into t_tok values ('T950', public.issue_qr('T950', 'Wali Satu', 'Ibu', '0811')), ('T951', public.issue_qr('T951', 'Wali Dua', 'Ayah', '0812'));
reset role;
update public.guardians set user_id = '00000000-0000-0000-0000-0000000000c1' where student_nis = 'T950';
update public.guardians set user_id = '00000000-0000-0000-0000-0000000000c2' where student_nis = 'T951';

-- roles
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
select is(public.current_app_role(), 'superadmin', 'superadmin keeps its role');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is(public.current_app_role(), 'petugas', 'petugas keeps petugas role');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select is(public.current_app_role(), 'wali', 'linked guardian is wali');
select is(public.current_staff_role(), null, 'wali is not staff');

-- wali sees only their own QR
select is((public.my_qr())->>'nis', 'T950', 'my_qr returns own student');
select is((public.my_qr())->>'token', (select tok from t_tok where nis = 'T950'), 'my_qr returns own token');

-- reset: new token works, old one is rejected
insert into t_tok select 'new', public.reset_my_qr();
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is((public.check_pickup((select tok from t_tok where nis = 'T950')))->>'status', 'rejected', 'old token rejected after reset');
select is((public.check_pickup((select tok from t_tok where nis = 'new')))->>'status', 'ready', 'new token scans');
select is((public.check_pickup((select tok from t_tok where nis = 'T951')))->>'status', 'ready', 'other guardian untouched by reset');

-- wali cannot use staff functions
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select throws_ok($$select public.check_pickup('x')$$, '42501', null, 'wali cannot scan');
select throws_ok($$select public.issue_qr('T951', 'X', 'Y', '1')$$, '42501', null, 'wali cannot issue QR');
select is((select count(*) from public.guardian_qr_tokens)::int, 0, 'wali cannot read the token table');

-- a QR revoked by the school stays revoked
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
select public.revoke_qr('T950');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select is((public.my_qr())->>'is_active', 'false', 'wali still signs in and sees the QR is revoked');
select throws_ok($$select public.reset_my_qr()$$, '42501', null, 'wali cannot reactivate a revoked QR');

reset role;
select * from finish();
rollback;
