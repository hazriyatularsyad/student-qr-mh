import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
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

  return (
    <View style={s.wrap}>
      {msg && <Text style={s.msg}>{msg}</Text>}
      <View style={[{ gap: 12 }, wide && { flexDirection: 'row', alignItems: 'flex-start' }]}>
        <Panel style={wide ? { width: 320 } : undefined}>
          <Field placeholder="Nama lengkap" value={f.full_name} onChangeText={(v) => setF({ ...f, full_name: v })} />
          <Field placeholder="Email" autoCapitalize="none" keyboardType="email-address" value={f.email} onChangeText={(v) => setF({ ...f, email: v })} />
          <Field placeholder="Kata sandi, min. 8 karakter" secureTextEntry value={f.password} onChangeText={(v) => setF({ ...f, password: v })} />
          {isSuper ? (
            <>
              <View style={[s.chips, { flexWrap: 'wrap' }]}>
                {(['petugas', 'admin', 'superadmin'] as const).map((r) => (
                  <Pressable key={r} onPress={() => setRole(r)} style={[s.chip, role === r && { backgroundColor: colors.gold }]}>
                    <Text style={[s.chipText, role === r && { color: colors.onBright }]}>{r === 'admin' ? 'admin jenjang' : r}</Text>
                  </Pressable>
                ))}
              </View>
              {role !== 'superadmin' && (
                <View style={[s.chips, { flexWrap: 'wrap' }]}>
                  {(role === 'admin' ? ['TK', 'SD', 'SMP', 'SMA'] : [null, 'TK', 'SD', 'SMP', 'SMA']).map((j) => (
                    <Pressable key={j ?? 'all'} accessibilityRole="button" accessibilityLabel={`Jenjang ${j ?? 'semua'}`} onPress={() => setLevel(j)} style={[s.chip, level === j && { backgroundColor: colors.gold }]}>
                      <Text style={[s.chipText, level === j && { color: colors.onBright }]}>{j ?? 'Semua'}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </>
          ) : (
            <Text style={s.meta}>Akun baru menjadi petugas jenjang Anda.</Text>
          )}
          <Btn icon="person-add-outline" label="Buat akun" onPress={create} />
        </Panel>
        <FlatList
          style={[s.list, { flex: 1 }]}
          data={rows}
          keyExtractor={(r) => r.id}
          ItemSeparatorComponent={Separator}
          renderItem={({ item }) => (
            <View style={s.row}>
              <Avatar name={item.full_name} seed={item.id} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={s.name}>{item.full_name}</Text>
                <Text style={s.meta}>{item.role === 'admin' ? 'admin jenjang' : item.role}{item.jenjang ? ` ${item.jenjang}` : ''}{item.is_active ? '' : ', nonaktif'}</Text>
                {isSuper && item.role === 'petugas' && (
                  <View style={[s.chips, { marginTop: 6, flexWrap: 'wrap' }]}>
                    {[null, 'TK', 'SD', 'SMP', 'SMA'].map((j) => (
                      <Pressable key={j ?? 'all'} accessibilityRole="button" accessibilityLabel={`Jenjang ${j ?? 'semua'} untuk ${item.full_name}`} onPress={() => void setStaffLevel(item, j)} style={[s.chip, { minHeight: 36, paddingHorizontal: 12 }, item.jenjang === j && { backgroundColor: colors.gold }]}>
                        <Text style={[s.chipText, item.jenjang === j && { color: colors.onBright }]}>{j ?? 'Semua'}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
              {item.id === session?.user.id ? (
                <Text style={s.meta}>Akun Anda</Text> // deactivating yourself locks the only admin out
              ) : (
                <Pressable accessibilityRole="button" onPress={() => toggle(item)}>
                  <Text style={s.link}>{item.is_active ? 'Nonaktifkan' : 'Aktifkan'}</Text>
                </Pressable>
              )}
            </View>
          )}
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: 16, gap: 12 },
  msg: { color: colors.goldDeep, fontSize: 15, fontWeight: '600' },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { minHeight: 44, paddingHorizontal: 18, borderRadius: radius, borderWidth: 1, borderColor: colors.line, backgroundColor: 'rgba(255,255,255,0.45)', justifyContent: 'center' },
  chipText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  list: { ...glass, borderRadius: radius, flexGrow: 0 },
  row: { flexDirection: 'row', alignItems: 'center', padding: 16 },
  name: { fontSize: 17, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 14, color: colors.muted },
  link: { color: colors.goldDeep, fontSize: 15, fontWeight: '800', paddingVertical: 8 },
});
