import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Btn, Field, Panel, Separator } from '@/components/form';
import { Avatar } from '@/components/Bento';
import { Icon } from '@/components/Icon';
import { addStudent, listQrCards, listStudents, type Student } from '@/lib/admin';
import { CLASS_HINT, classFolderOf, getClassFolder, levelOf, normalizeClassName } from '@/lib/grade';
import { confirmMakeAccounts } from '@/lib/guardianAccounts';
import { useWide } from '@/lib/layout';
import { downloadCards } from '@/lib/qrDownload';
import { colors, glass, radius, tones } from '@/theme';

export default function GradeStudents() {
  const router = useRouter();
  const wide = useWide();
  const { grade } = useLocalSearchParams<{ grade: string }>();
  const folder = getClassFolder(grade);
  const folderId = folder?.id ?? grade;
  const folderLabel = folder?.label ?? `Kelas ${grade}`;
  const emptyForm = { nis: '', full_name: '', nickname: '', class_name: folder?.defaultPrefix ?? '' };

  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Student[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [open, setOpen] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);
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

  const shown = rows.filter((r) => classFolderOf(r.class_name) === folderId);
  const makeAccounts = () => confirmMakeAccounts(folderLabel, (r) => classFolderOf(r.class_name) === folderId, setMsg);

  const printClassQr = async () => {
    const nisList = shown.filter((x) => x.is_active).map((x) => x.nis);
    if (nisList.length === 0) {
      setMsg(`Belum ada murid aktif di ${folderLabel}.`);
      return;
    }
    setQrBusy(true);
    try {
      const cards = await listQrCards(nisList);
      if (cards.length === 0) {
        setMsg(`Belum ada QR tersimpan di ${folderLabel}.`);
      } else {
        await downloadCards(cards);
        setMsg(`${cards.length} kartu QR ${folderLabel} berhasil dibuat.`);
      }
    } catch {
      setMsg(`Gagal memuat QR untuk ${folderLabel}.`);
    }
    setQrBusy(false);
  };

  const formPanel = (
    <Panel style={wide ? { width: 320 } : undefined}>
      <Field placeholder="NIS" value={form.nis} onChangeText={(v) => setForm({ ...form, nis: v })} />
      <Field placeholder="Nama lengkap" value={form.full_name} onChangeText={(v) => setForm({ ...form, full_name: v })} />
      <Field placeholder="Panggilan (dibaca suara)" value={form.nickname} onChangeText={(v) => setForm({ ...form, nickname: v })} />
      <Field placeholder={folder?.placeholder ?? `Kelas, mis. ${grade}-A`} value={form.class_name} onChangeText={(v) => setForm({ ...form, class_name: v })} />
      <Btn icon="save-outline" label="Simpan murid" onPress={save} />
    </Panel>
  );

  return (
    <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: folderLabel }} />
      <View style={s.head}>
        <Text style={s.count}>{shown.length} murid {folderLabel}</Text>
        <View style={s.actions}>
          <Btn
            icon="qr-code-outline"
            label={qrBusy ? 'Memuat QR…' : `Muat QR ${folderLabel}`}
            tone={colors.line}
            onPress={printClassQr}
            disabled={qrBusy || shown.length === 0}
          />
          <Btn icon="key-outline" label={`Buat akun wali ${folderLabel}`} tone={tones.teal.bg} onPress={makeAccounts} disabled={shown.length === 0} />
          {!wide && <Btn icon={open ? 'close' : 'add'} label={open ? 'Tutup form' : 'Tambah murid'} onPress={() => setOpen(!open)} />}
        </View>
      </View>
      {msg && <Text style={s.msg}>{msg}</Text>}
      <View style={[s.body, wide && { flexDirection: 'row', alignItems: 'flex-start' }]}>
        {(wide || open) && formPanel}
        <View style={{ flex: 1, gap: 10 }}>
          <Field icon="search-outline" placeholder="Cari nama atau NIS" value={q} onChangeText={setQ} />
          <View style={s.list}>
            {shown.length === 0 ? (
              <Text style={s.empty}>Belum ada murid di {folderLabel}.</Text>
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
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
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
