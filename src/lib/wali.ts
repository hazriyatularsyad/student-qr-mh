import { supabase } from '@/lib/supabase';

// Guardians type only their NIS; their auth account is NIS@wali.invalid (see guardian-accounts function).
export const toLoginEmail = (id: string) => {
  const v = id.trim();
  return v.includes('@') ? v : `${v.toLowerCase()}@wali.invalid`;
};

export const isValidPin = (pin: string) => /^\d{6}$/.test(pin);

export type MyQr = {
  nis: string; student_name: string; class_name: string; guardian_name: string;
  is_active: boolean; token: string | null;
};

export async function myQr(): Promise<MyQr> {
  const { data, error } = await supabase.rpc('my_qr');
  if (error) throw error;
  return data as MyQr;
}

export async function resetMyQr(): Promise<string> {
  const { data, error } = await supabase.rpc('reset_my_qr');
  if (error) throw error;
  return data as string;
}

export async function changePin(pin: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password: pin });
  if (error) throw error;
}
