import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Btn, DateField, Panel, Select, type Option } from '@/components/form';
import { LogList } from '@/components/LogList';
import { listClasses } from '@/lib/admin';
import { LEVELS, levelOf } from '@/lib/grade';
import { listLogs } from '@/lib/logs';
import { downloadReport } from '@/lib/reportPdf';
import type { LogRow } from '@/lib/types';
import { useWide } from '@/lib/layout';
import { colors } from '@/theme';

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
const monthStart = () => `${today().slice(0, 8)}01`;
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const LIMIT = 5000; // list_pickup_logs returns at most this many rows

const STATUSES: Option[] = [
  { label: 'Semua status', value: '' },
  { label: 'Terverifikasi', value: 'verified' },
  { label: 'Duplikat', value: 'duplicate' },
  { label: 'Ditolak', value: 'rejected' },
];
const JENJANG: Option[] = [{ label: 'Semua jenjang', value: '' }, ...LEVELS.map((l) => ({ label: l, value: l }))];

export default function Reports() {
  const wide = useWide();
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [level, setLevel] = useState('');
  const [cls, setCls] = useState('');
  const [status, setStatus] = useState('');
  const [classes, setClasses] = useState<string[]>([]);
  const [all, setAll] = useState<LogRow[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listClasses()
      .then(setClasses)
      .catch(() => {});
  }, []);

  const fromOk = isDate(from) ? from : undefined;
  const toOk = isDate(to) ? to : undefined;
  const badRange = !!fromOk && !!toOk && fromOk > toOk;

  const load = useCallback(async () => {
    if (badRange) { setAll([]); return; }
    try { setAll(await listLogs({ date: fromOk, to: toOk, class: cls, status })); setErr(null); }
    catch { setErr('Gagal memuat laporan.'); }
  }, [fromOk, toOk, cls, status, badRange]);
  useEffect(() => { void load(); }, [load]);

  // The RPC filters by class only; jenjang is derived from class_name here.
  const rows = level ? all.filter((r) => levelOf(r.class_name ?? '') === level) : all;
  const classOptions: Option[] = [
    { label: 'Semua kelas', value: '' },
    ...classes.filter((c) => !level || levelOf(c) === level).map((c) => ({ label: `Kelas ${c}`, value: c })),
  ];
  const pickLevel = (v: string) => { setLevel(v); setCls(''); };

  const exportPdf = async () => {
    setNote(null);
    if (rows.length === 0) { setNote('Tidak ada data untuk diunduh. Ubah filter dulu.'); return; }
    setBusy(true);
    try {
      await downloadReport(rows, { date: fromOk, to: toOk, jenjang: level || undefined, kelas: cls || undefined, status: status || undefined });
    } catch { setNote('Gagal membuat PDF. Coba lagi.'); }
    setBusy(false);
  };

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Panel style={s.panel}>
        <View style={[s.row, !wide && s.stack]}>
          <View style={s.cell}><DateField label="Dari tanggal" value={from} onChange={setFrom} /></View>
          <View style={s.cell}><DateField label="Sampai tanggal" value={to} onChange={setTo} /></View>
        </View>
        <View style={[s.row, s.rowSelects, !wide && s.stack]}>
          <View style={[s.cell, { zIndex: 3 }]}><Select label="Jenjang" value={level} options={JENJANG} onChange={pickLevel} /></View>
          <View style={[s.cell, { zIndex: 2 }]}><Select label="Kelas" value={cls} options={classOptions} onChange={setCls} /></View>
          <View style={s.cell}><Select label="Status" value={status} options={STATUSES} onChange={setStatus} /></View>
        </View>
      </Panel>
      {badRange && <Text style={s.err}>Tanggal awal tidak boleh setelah tanggal akhir.</Text>}
      <Btn icon="document-text-outline" label={busy ? 'Membuat PDF…' : `Unduh PDF (${rows.length} data)`} onPress={exportPdf} disabled={busy} />
      {rows.length >= LIMIT && <Text style={s.err}>Hanya {LIMIT} data terbaru yang ditampilkan. Persempit rentang tanggal.</Text>}
      {note && <Text style={s.err}>{note}</Text>}
      {err && <Text style={s.err}>{err}</Text>}
      <LogList rows={rows} inline showDate={fromOk !== toOk} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: 16, gap: 8, backgroundColor: colors.bg },
  // The dropdown lists float: the panel must sit above the button and log list that follow it.
  panel: { zIndex: 10 },
  row: { flexDirection: 'row', gap: 10 },
  rowSelects: { zIndex: 2 },
  stack: { flexDirection: 'column' },
  cell: { flex: 1 }, // select cells get descending zIndex: stacked on phones, each list must paint over the fields below
  err: { color: colors.danger },
});
