import { supabase } from '@/lib/supabase';
import type { Card, PinSlip } from '@/lib/cards';
import type { ImportRow } from '@/lib/csv';

export type ImportResult =
  | { ok: true; issued: { nis: string; student_name: string; class_name: string; token: string }[] }
  | { ok: false; errors: { row: number; message: string }[] };

export type Student = {
  nis: string; full_name: string; nickname: string | null; class_name: string;
  photo_url: string | null; is_active: boolean;
};
export type Guardian = { id: string; student_nis: string; full_name: string; relationship: string; phone_number: string; is_active: boolean; user_id: string | null };
export type StaffRow = { id: string; full_name: string; role: 'petugas' | 'admin' | 'superadmin'; is_active: boolean; jenjang: string | null };

export async function importStudents(rows: ImportRow[]): Promise<ImportResult> {
  const { data, error } = await supabase.rpc('import_students', { p_rows: rows });
  if (error) throw error;
  return data as ImportResult;
}

export async function issueQr(nis: string, fullName: string, relationship: string, phone: string): Promise<string> {
  const { data, error } = await supabase.rpc('issue_qr', {
    p_nis: nis, p_full_name: fullName, p_relationship: relationship, p_phone: phone,
  });
  if (error) throw error;
  return data as string;
}

export async function revokeQr(nis: string): Promise<void> {
  const { error } = await supabase.rpc('revoke_qr', { p_nis: nis });
  if (error) throw error;
}

const PAGE = 1000; // PostgREST max_rows: one request never returns more

// Every matching student, fetched page by page, so folders and counts see the whole school.
export async function listStudents(q = ''): Promise<Student[]> {
  const out: Student[] = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase.from('students').select('*').order('class_name').order('full_name').order('nis').range(from, from + PAGE - 1);
    if (q) query = query.or(`full_name.ilike.%${q}%,nis.ilike.%${q}%`);
    const { data, error } = await query;
    if (error) throw error;
    out.push(...((data ?? []) as Student[]));
    if (!data || data.length < PAGE) return out;
  }
}

export async function saveStudent(s: Pick<Student, 'nis' | 'full_name' | 'nickname' | 'class_name'>): Promise<void> {
  const { error } = await supabase.rpc('update_student', {
    p_nis: s.nis, p_full_name: s.full_name, p_nickname: s.nickname, p_class_name: s.class_name,
  });
  if (error) throw error;
}

// New student only: a taken NIS fails instead of overwriting someone else's record.
export async function addStudent(s: Pick<Student, 'nis' | 'full_name' | 'nickname' | 'class_name'>): Promise<'ok' | 'taken'> {
  const { error } = await supabase.from('students').insert(s);
  if (error?.code === '23505') return 'taken';
  if (error) throw error;
  return 'ok';
}

export async function setStudentActive(nis: string, active: boolean): Promise<void> {
  const { error } = await supabase.from('students').update({ is_active: active }).eq('nis', nis);
  if (error) throw error;
}

export async function deleteStudent(nis: string): Promise<void> {
  const { error } = await supabase.from('students').delete().eq('nis', nis);
  if (error) throw error;
}

export async function getGuardian(nis: string): Promise<Guardian | null> {
  const { data, error } = await supabase.from('guardians')
    .select('id, student_nis, full_name, relationship, phone_number, is_active, user_id').eq('student_nis', nis).maybeSingle();
  if (error) throw error;
  return data as Guardian | null;
}

export async function uploadPhoto(nis: string, uri: string): Promise<void> {
  const path = `${nis}.jpg`;
  const body = await (await fetch(uri)).arrayBuffer();
  const up = await supabase.storage.from('student-photos').upload(path, body, { contentType: 'image/jpeg', upsert: true });
  if (up.error) throw up.error;
  const { error } = await supabase.from('students').update({ photo_url: path }).eq('nis', nis);
  if (error) throw error;
}

export async function listStaff(): Promise<StaffRow[]> {
  const { data, error } = await supabase.from('staff').select('id, full_name, role, is_active, jenjang').order('full_name');
  if (error) throw error;
  return (data ?? []) as StaffRow[];
}

export async function setStaffActive(id: string, active: boolean): Promise<void> {
  const { error } = await supabase.from('staff').update({ is_active: active }).eq('id', id);
  if (error) throw error;
}

export async function setStaffJenjang(id: string, jenjang: string | null): Promise<void> {
  const { error } = await supabase.from('staff').update({ jenjang }).eq('id', id);
  if (error) throw error;
}

export async function createStaff(b: { email: string; password: string; full_name: string; role: StaffRow['role']; jenjang: string | null }): Promise<void> {
  const { error } = await supabase.functions.invoke('create-staff', { body: b });
  if (error) throw error;
}

export async function getCounts(): Promise<{ students: number; staff: number }> {
  const [a, b] = await Promise.all([
    supabase.from('students').select('nis', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('staff').select('id', { count: 'exact', head: true }).eq('is_active', true),
  ]);
  if (a.error) throw a.error;
  if (b.error) throw b.error;
  return { students: a.count ?? 0, staff: b.count ?? 0 };
}

// Admin-only (RLS). Null when the QR was issued before tokens were stored: reissue to get a downloadable one.
export async function getQrToken(guardianId: string): Promise<string | null> {
  const { data, error } = await supabase.from('guardian_qr_tokens').select('token').eq('guardian_id', guardianId).maybeSingle();
  if (error) throw error;
  return (data?.token as string | undefined) ?? null;
}

export async function listQrCards(nisList?: string[]): Promise<Card[]> {
  let query = supabase
    .from('guardians')
    .select('student_nis, students!inner(full_name, class_name, is_active), guardian_qr_tokens!inner(token)')
    .eq('is_active', true)
    .eq('students.is_active', true);
  if (nisList && nisList.length > 0) query = query.in('student_nis', nisList);
  const { data, error } = await query;
  if (error) throw error;
  type Row = {
    student_nis: string;
    students: { full_name: string; class_name: string } | { full_name: string; class_name: string }[];
    guardian_qr_tokens: { token: string } | { token: string }[];
  };
  return ((data ?? []) as unknown as Row[])
    .map((r) => {
      const st = Array.isArray(r.students) ? r.students[0] : r.students;
      const tk = Array.isArray(r.guardian_qr_tokens) ? r.guardian_qr_tokens[0] : r.guardian_qr_tokens;
      if (!st || !tk?.token) return null;
      return { nis: r.student_nis, studentName: st.full_name, className: st.class_name, token: tk.token };
    })
    .filter((x): x is Card => x !== null)
    .sort((a, b) => a.className.localeCompare(b.className) || a.studentName.localeCompare(b.studentName));
}

// Creates guardian logins (NIS + random PIN) for active guardians without one; all, or only the given NIS.
// The PINs come back only here, once.
export async function createGuardianAccounts(nis?: string[]): Promise<{ created: PinSlip[]; failed: string[] }> {
  const { data, error } = await supabase.functions.invoke('guardian-accounts', { body: { action: 'create', nis } });
  if (error) throw error;
  return data as { created: PinSlip[]; failed: string[] };
}

export async function resetGuardianPin(nis: string): Promise<PinSlip> {
  const { data, error } = await supabase.functions.invoke('guardian-accounts', { body: { action: 'reset_pin', nis } });
  if (error) throw error;
  return data as PinSlip;
}

// Distinct class names of active students, for the report filter.
export async function listClasses(): Promise<string[]> {
  const { data, error } = await supabase.from('students').select('class_name').eq('is_active', true);
  if (error) throw error;
  return [...new Set((data ?? []).map((r) => r.class_name as string))]
    .sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
}
