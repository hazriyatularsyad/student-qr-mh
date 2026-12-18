-- Deleting a student also deletes their pickup history (and their guardian's), so admin delete works.
-- Before: both FKs were NO ACTION, so any student who had been scanned could not be deleted.

alter table public.pickup_logs
  drop constraint pickup_logs_student_nis_fkey,
  add constraint pickup_logs_student_nis_fkey
    foreign key (student_nis) references public.students(nis) on delete cascade,
  drop constraint pickup_logs_guardian_id_fkey,
  add constraint pickup_logs_guardian_id_fkey
    foreign key (guardian_id) references public.guardians(id) on delete cascade;
