import { createClient } from 'npm:@supabase/supabase-js@2';
import { createHandler, type Target } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

type Row = {
  id: string; student_nis: string; user_id: string | null;
  students: { full_name: string; class_name: string } | { full_name: string; class_name: string }[];
};

Deno.serve(createHandler({
  getCallerRole: async (authHeader) => {
    const caller = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
    const { data } = await caller.rpc('current_staff_role');
    return (data as string | null) ?? null;
  },
  listTargets: async (authHeader, nis) => {
    const caller = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
    let q = caller.from('guardians')
      .select('id, student_nis, user_id, students!inner(full_name, class_name, is_active)')
      .eq('is_active', true)
      .eq('students.is_active', true);
    if (nis) q = q.in('student_nis', nis);
    const { data, error } = await q;
    if (error) throw error;
    return ((data ?? []) as unknown as Row[]).map((r): Target => {
      const s = Array.isArray(r.students) ? r.students[0] : r.students;
      return { guardian_id: r.id, nis: r.student_nis, student_name: s.full_name, class_name: s.class_name, user_id: r.user_id };
    });
  },
  createAuthUser: async (email, password) => {
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) throw error ?? new Error('createUser failed');
    return { id: data.user.id };
  },
  linkGuardian: async (guardianId, userId) => {
    const { error } = await admin.from('guardians').update({ user_id: userId }).eq('id', guardianId);
    if (error) throw error;
  },
  deleteAuthUser: async (id) => { await admin.auth.admin.deleteUser(id); },
  setPassword: async (userId, password) => {
    const { error } = await admin.auth.admin.updateUserById(userId, { password });
    if (error) throw error;
  },
}));
