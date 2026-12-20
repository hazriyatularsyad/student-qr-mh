import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Avatar } from '@/components/Bento';
import { Btn, Field, Panel, Separator } from '@/components/form';
import { createStaff, listStaff, setStaffActive, setStaffJenjang, type StaffRow } from '@/lib/admin';
import { useAuth } from '@/lib/auth';
import { confirmAction } from '@/lib/confirm';
import { useWide } from '@/lib/layout';
import { colors, glass, radius } from '@/theme';

export default function Staff() {
  const wide = useWide();
  const { session } = useAuth();
  const [rows, setRows] = useState<StaffRow[]>([]);
  const [f, setF] = useState({ email: '', password: '', full_name: '' });
  const { role: myRole } = useAuth();
  const isSuper = myRole === 'superadmin';
  const [role, setRole] = useState<StaffRow['role']>('petugas');
  const [level, setLevel] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => { try { setRows(await listStaff()); } catch { setMsg('Gagal memuat akun.'); } }, []);
  useEffect(() => { void load(); }, [load]);

  const create = async () => {
    if (!f.email.includes('@') || f.password.length < 8 || !f.full_name.trim()) { setMsg('Email valid, kata sandi minimal 8 karakter, dan nama wajib diisi.'); return; }
    if (isSuper && role === 'admin' && !level) { setMsg('Pilih jenjang untuk admin jenjang.'); return; }
    // the server puts a level admin's petugas in their own level
    try { await createStaff({ ...f, full_name: f.full_name.trim(), role: isSuper ? role : 'petugas', jenjang: isSuper && role !== 'superadmin' ? level : null }); setF({ email: '', password: '', full_name: '' }); setMsg('Akun dibuat.'); void load(); }
    catch { setMsg('Gagal membuat akun.'); }
  };

  const toggle = (item: StaffRow) => {
    const run = async () => {
      try { await setStaffActive(item.id, !item.is_active); void load(); } catch { setMsg('Gagal mengubah status akun.'); }
    };
    if (item.is_active) confirmAction('Nonaktifkan akun?', `${item.full_name} tidak bisa masuk lagi sampai diaktifkan.`, run, 'Nonaktifkan');
    else void run();
  };

  const setStaffLevel = async (item: StaffRow, jenjang: string | null) => {
    try { await setStaffJenjang(item.id, jenjang); void load(); } catch { setMsg('Gagal mengubah jenjang petugas.'); }
  };

  const roleText = (r: StaffRow) =>
    r.role === 'superadmin' ? 'Superadmin' : r.role === 'admin' ? `Admin ${r.jenjang}` : `Petugas ${r.jenjang ?? 'semua jenjang'}`;

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      {msg && <Text style={s.msg}>{msg}</Text>}
      <View style={[{ gap: 16 }, wide && { flexDirection: 'row', alignItems: 'flex-start' }]}>
        <Panel style={{ ...s.form, ...(wide ? { width: 340 } : {}) }}>
          <Text style={s.title}>Akun baru</Text>
          <View style={s.group}>
            <Field placeholder="Nama lengkap" value={f.full_name} onChangeText={(v) => setF({ ...f, full_name: v })} />
            <Field placeholder="Email" autoCapitalize="none" keyboardType="email-address" value={f.email} onChangeText={(v) => setF({ ...f, email: v })} />
            <Field placeholder="Kata sandi, min. 8 karakter" secureTextEntry value={f.password} onChangeText={(v) => setF({ ...f, password: v })} />
          </View>
          {isSuper ? (
            <>
              <View style={s.group}>
                <Text style={s.label}>Peran</Text>
                <Segmented
                  name="Peran"
                  value={role}
                  onChange={(v) => setRole(v as StaffRow['role'])}
                  options={[{ label: 'Petugas', value: 'petugas' }, { label: 'Admin', value: 'admin' }, { label: 'Superadmin', value: 'superadmin' }]}
                />
                <Text style={s.hint}>
                  {role === 'petugas' ? 'Memindai QR di gerbang.' : role === 'admin' ? 'Mengurus murid dan petugas satu jenjang.' : 'Mengurus semua jenjang dan semua akun.'}
                </Text>
              </View>
              {role !== 'superadmin' && (
                <View style={s.group}>
                  <Text style={s.label}>Jenjang</Text>
                  <Segmented
                    name="Jenjang"
                    value={level}
                    onChange={setLevel}
                    options={role === 'admin' ? LEVELS : [{ label: 'Semua', value: null }, ...LEVELS]}
                  />
                </View>
              )}
            </>
          ) : (
            <Text style={s.hint}>Akun baru menjadi petugas jenjang Anda.</Text>
          )}
          <Btn icon="person-add-outline" label="Buat akun" onPress={create} />
        </Panel>
        <View style={[s.list, { flex: 1 }]}>
          {rows.map((item, n) => (
            <View key={item.id}>
              {n > 0 && <Separator />}
              <View style={s.row}>
                <View style={s.rowTop}>
                  <View style={[s.rowIdentity, !item.is_active && { opacity: 0.55 }]}>
                    <Avatar name={item.full_name} seed={item.id} />
                    <View style={s.rowBody}>
                      <Text style={s.name}>{item.full_name}</Text>
                      <Text style={s.meta}>{roleText(item)}{item.is_active ? '' : ', nonaktif'}</Text>
                    </View>
                  </View>
                  {item.id === session?.user.id ? (
                    <Text style={s.meta}>Akun Anda</Text> // deactivating yourself locks the only admin out
                  ) : (
                    <Pressable accessibilityRole="button" onPress={() => toggle(item)} style={s.action}>
                      <Text style={[s.link, { color: item.is_active ? colors.danger : colors.gold }]}>{item.is_active ? 'Nonaktifkan' : 'Aktifkan'}</Text>
                    </Pressable>
                  )}
                </View>
                {isSuper && item.role === 'petugas' && (
                  <View style={[s.rowLevel, wide && { marginLeft: 56 }, !item.is_active && { opacity: 0.55 }]}>
                    <Segmented
                      compact
                      name={`Jenjang ${item.full_name}`}
                      value={item.jenjang}
                      onChange={(j) => void setStaffLevel(item, j)}
                      options={[{ label: 'Semua', value: null }, ...LEVELS]}
                    />
                  </View>
                )}
              </View>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const LEVELS = ['TK', 'SD', 'SMP', 'SMA'].map((j) => ({ label: j, value: j as string | null }));

// One row of equal-width choices; the picked one is lime with black text, the rest sit quietly on the card.
function Segmented({ name, value, options, onChange, compact }: {
  name: string; value: string | null; options: { label: string; value: string | null }[]; onChange: (v: string | null) => void; compact?: boolean;
}) {
  return (
    <View style={s.segments} accessibilityRole="radiogroup" accessibilityLabel={name}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.label} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${name}: ${o.label}`}
            onPress={() => onChange(o.value)} style={[s.segment, compact && s.segmentCompact, on && { backgroundColor: colors.gold, borderColor: colors.gold }]}>
            <Text style={[s.segmentText, on && { color: colors.onBright }]} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 16, gap: 12 },
  msg: { color: colors.goldDeep, fontSize: 15, fontWeight: '600' },
  form: { gap: 20, padding: 20 },
  group: { gap: 10 },
  title: { fontSize: 20, fontWeight: '800', color: colors.ink },
  label: { fontSize: 13, fontWeight: '700', color: colors.muted },
  hint: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  segments: { flexDirection: 'row', gap: 6 },
  segment: { flexGrow: 1, flexShrink: 0, minHeight: 44, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.cream, alignItems: 'center', justifyContent: 'center' },
  segmentCompact: { minHeight: 36 },
  segmentText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  list: { ...glass, borderRadius: radius, overflow: 'hidden' },
  row: { gap: 12, paddingVertical: 16, paddingHorizontal: 20 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowIdentity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowBody: { flex: 1, gap: 2 },
  rowLevel: { maxWidth: 360 },
  name: { fontSize: 17, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 14, color: colors.muted },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  link: { fontSize: 15, fontWeight: '800' },
});
