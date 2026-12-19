begin;
select plan(17);

-- level_of mirrors levelOf() in src/lib/grade.ts
select is(public.level_of('TK-A'), 'TK', 'TK-A');
select is(public.level_of('tk b'), 'TK', 'tk b');
select is(public.level_of('TK'), 'TK', 'bare TK');
select is(public.level_of('Kelas 3-A'), 'SD', 'Kelas prefix');
select is(public.level_of('4b'), 'SD', '4b');
select is(public.level_of('6-C'), 'SD', '6-C');
select is(public.level_of('smp 8c'), 'SMP', 'smp 8c');
select is(public.level_of('VIII-A'), 'SMP', 'roman VIII');
select is(public.level_of('10-IPA'), 'SMA', '10-IPA');
select is(public.level_of('XII IPS'), 'SMA', 'roman XII');
select is(public.level_of('xyz'), null, 'unknown class');
select is(public.level_of('13-A'), null, 'grade 13 is not a level');

insert into public.students (nis, full_name, class_name) values
  ('L1', 'Tk Satu', 'TK-A'), ('L2', 'Sd Dua', '2-B'), ('L3', 'Smp Tiga', '7-A'), ('L4', 'Sma Empat', '11-IPA');
select is((select jenjang from public.students where nis = 'L2'), 'SD', 'jenjang is computed on insert');
update public.students set class_name = '7-A' where nis = 'L2';
select is((select jenjang from public.students where nis = 'L2'), 'SMP', 'jenjang follows a class change');
select ok(exists (select 1 from public.murid_tk where nis = 'L1') and not exists (select 1 from public.murid_tk where nis = 'L3'), 'murid_tk holds only TK');

set local role anon;
select throws_ok($$select * from public.murid_sd$$, '42501', null, 'anon cannot read a level view');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000dead","role":"authenticated"}', true);
select is((select count(*)::int from public.murid_sma), 0, 'a non-admin sees no rows through the view (RLS applies)');
reset role;

select * from finish();
