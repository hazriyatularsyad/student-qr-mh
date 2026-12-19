import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Field, Panel, Separator } from '@/components/form';
import { Avatar, BentoGrid, IconBadge, Tile, TileLabel, TileValue } from '@/components/Bento';
import { Icon } from '@/components/Icon';
import { addStudent, listStudents, type Student } from '@/lib/admin';
import { CLASS_HINT, countByFolder, isLevel, LEVEL_META, levelOf, normalizeClassName, type Level } from '@/lib/grade';
import { confirmMakeAccounts } from '@/lib/guardianAccounts';
import { useWide } from '@/lib/layout';
import { colors, glass, radius, tones, type Tone } from '@/theme';

const FOLDER_TONES: Tone[] = ['gold', 'forest', 'coral', 'teal', 'plum', 'indigo'];

export default function LevelStudents() {
  const router = useRouter();
  const wide = useWide();
  const { level: rawLevel } = useLocalSearchParams<{ level: string }>();
  const level: Level = isLevel(rawLevel) ? (rawLevel.toUpperCase() as Level) : 'SD';
  const meta = LEVEL_META[level];
  const defaultPlaceholder = meta.folders[0]?.placeholder ?? 'Kelas, mis. 3-A';
  const emptyForm = { nis: '', full_name: '', nickname: '', class_name: '' };

  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Student[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setRows(await listStudents(q)); } catch { setMsg('Gagal memuat data murid.'); }
  }, [q]);
  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (!form.nis.trim() || !form.full_name.trim() || !form.class_name.trim()) {
      setMsg('NIS, nama, dan kelas wajib diisi.');
      return;
    }
    const class_name = normalizeClassName(form.class_name);
    if (!levelOf(class_name)) { setMsg(CLASS_HINT); return; }
    try {
      const r = await addStudent({ nis: form.nis.trim(), full_name: form.full_name.trim(), nickname: form.nickname.trim() || null, class_name });
      if (r === 'taken') { setMsg(`NIS ${form.nis.trim()} sudah dipakai murid lain.`); return; }
      setForm(emptyForm);
      setMsg('Murid disimpan.');
      setOpen(false);
      void load();
    } catch {
      setMsg('Gagal menyimpan murid.');
    }
  };

  const shown = rows.filter((r) => levelOf(r.class_name) === level);
  const counts = countByFolder(shown, level);
  const makeAccounts = () => confirmMakeAccounts(meta.label, (r) => levelOf(r.class_name) === level, setMsg);

  const formPanel = (
    <Panel style={wide ? { width: 320 } : undefined}>
      <Field placeholder="NIS" value={form.nis} onChangeText={(v) => setForm({ ...form, nis: v })} />
      <Field placeholder="Nama lengkap" value={form.full_name} onChangeText={(v) => setForm({ ...form, full_name: v })} />
      <Field placeholder="Panggilan (dibaca suara)" value={form.nickname} onChangeText={(v) => setForm({ ...form, nickname: v })} />
      <Field placeholder={defaultPlaceholder} value={form.class_name} onChangeText={(v) => setForm({ ...form, class_name: v })} />
      <Btn icon="save-outline" label="Simpan murid" onPress={save} />
    </Panel>
  );

  return (
    <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: meta.label }} />
      <View style={s.head}>
        <Text style={s.count}>{shown.length} murid {meta.label}</Text>
        {!wide && <Btn icon={open ? 'close' : 'add'} label={open ? 'Tutup form' : 'Tambah murid'} onPress={() => setOpen(!open)} />}
      </View>
      {msg && <Text style={s.msg}>{msg}</Text>}
      <Btn icon="key-outline" label={`Buat akun wali ${meta.label}`} tone={tones.teal.bg} onPress={makeAccounts} />
      <BentoGrid>
        {meta.folders.map((folder, i) => {
          const tone = FOLDER_TONES[i % FOLDER_TONES.length];
          const count = counts[folder.id] ?? 0;
          return (
            <Tile key={folder.id} tone={tone} shape="folder"
              label={`${folder.label}, ${count} murid`}
              onPress={() => router.push(`/students/kelas/${folder.id}`)}
              style={{ minHeight: 118, justifyContent: 'space-between' }}>
              <IconBadge name="folder-open" size={36} />
              <View>
                <TileValue tone={tone} size={26}>{folder.label}</TileValue>
                <TileLabel tone={tone}>{count} murid</TileLabel>
              </View>
            </Tile>
          );
        })}
      </BentoGrid>
      <View style={[s.body, wide && { flexDirection: 'row', alignItems: 'flex-start' }]}>
        {(wide || open) && formPanel}
        <View style={{ flex: 1, gap: 10 }}>
          <Field icon="search-outline" placeholder="Cari nama atau NIS" value={q} onChangeText={setQ} />
          <View style={s.list}>
            {shown.length === 0 ? (
              <Text style={s.empty}>Belum ada murid di jenjang {meta.label}.</Text>
            ) : shown.map((item, i) => (
              <View key={item.nis}>
                {i > 0 && <Separator />}
                <Pressable style={[s.row, !item.is_active && { opacity: 0.5 }]} onPress={() => router.push(`/students/${item.nis}`)}>
                  <Avatar name={item.full_name} seed={item.nis} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.name}>{item.full_name}</Text>
                    <Text style={s.meta}>NIS {item.nis}{item.is_active ? '' : ', nonaktif'}</Text>
                  </View>
                  <Text style={s.cls}>{item.class_name}</Text>
                  <Icon name="chevron-forward" size={20} color={colors.muted} />
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 16, gap: 12, paddingBottom: 32 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  body: { gap: 12 },
  count: { fontSize: 16, fontWeight: '700', color: colors.muted },
  msg: { color: colors.goldDeep, fontSize: 15, fontWeight: '600' },
  list: { ...glass, borderRadius: radius, flexGrow: 0 },
  row: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  name: { fontSize: 17, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 14, color: colors.muted },
  cls: { fontSize: 18, fontWeight: '800', color: colors.goldDeep },
  empty: { textAlign: 'center', color: colors.muted, padding: 32, fontSize: 16 },
});
