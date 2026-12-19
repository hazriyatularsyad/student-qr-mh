begin;
select plan(9);

select is((select count(*)::int from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'), 0, 'anon holds no table privilege in public');
select is((select count(*)::int from information_schema.role_routine_grants where grantee = 'anon' and routine_schema = 'public' and privilege_type = 'EXECUTE'), 0, 'anon can execute no public function');
select ok(not has_table_privilege('anon', 'public.students', 'select'), 'anon cannot read students');
select ok(not has_table_privilege('authenticated', 'public.pickup_logs', 'select'), 'logged-in users cannot read pickup_logs directly');
select ok(not has_table_privilege('authenticated', 'public.guardian_qr_tokens', 'insert'), 'logged-in users cannot write qr tokens directly');
select ok(has_table_privilege('authenticated', 'public.guardian_qr_tokens', 'select'), 'admin can still read qr tokens');
select ok(has_table_privilege('authenticated', 'public.students', 'update'), 'admin can still edit students');
select ok(has_function_privilege('authenticated', 'public.check_pickup(text, jsonb)', 'execute'), 'petugas can still scan');

create table public._grant_probe (id int);
select ok(not has_table_privilege('anon', 'public._grant_probe', 'select'), 'a new table is closed to anon by default');

select * from finish();
