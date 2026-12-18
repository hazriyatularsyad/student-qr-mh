import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import QRCode from 'react-native-qrcode-svg';
import { Btn, Panel } from '@/components/form';
import { listQrCards } from '@/lib/admin';
import type { Card } from '@/lib/cards';
import { xlsxToCsv, type ImportRow } from '@/lib/csv';
import { classFolderOf, getClassFolder, LEVEL_META, levelOf, LEVELS, type Level } from '@/lib/grade';
import { generateMissingQrCards, importCsvData, type ImportDataOutcome } from '@/lib/importFlow';
import { downloadCards, downloadQr } from '@/lib/qrDownload';
import { colors, fonts, glass, radius } from '@/theme';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function downloadTemplate() {
  const a = document.createElement('a');
  a.href = '/template-murid.xlsx';
  a.download = 'template-murid.xlsx';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export default function Import() {
  const [busy, setBusy] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);
  const [out, setOut] = useState<ImportDataOutcome | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [missingRows, setMissingRows] = useState<ImportRow[]>([]);
  const [cardSource, setCardSource] = useState<'import' | 'saved' | null>(null);
  const [savedLabel, setSavedLabel] = useState('Semua Murid Aktif');
  const [selectedLevel, setSelectedLevel] = useState<Level | null>(null);
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [fail, setFail] = useState<string | null>(null);

  const pick = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: [XLSX_MIME, 'text/csv', 'text/comma-separated-values', 'text/plain', '*/*'] });
    if (r.canceled) return;
    const asset = r.assets[0];
    const fileName = asset.name ?? asset.uri;
    if (/\.xls$/i.test(fileName)) { setFail('Format .xls lama tidak didukung. Simpan ulang sebagai .xlsx atau CSV.'); return; }
    setBusy(true); setOut(null); setFail(null); setNote(null); setCards([]); setMissingRows([]); setCardSource(null);
    try {
      const res = await fetch(asset.uri);
      const text = /\.xlsx$/i.test(fileName) ? await xlsxToCsv(await res.arrayBuffer()) : await res.text();
      const result = await importCsvData(text);
      setOut(result);
      if (result.kind === 'done') {
        setCards(result.cards);
        setMissingRows(result.missingRows);
        setCardSource('import');
      }
    } catch {
      setFail('Impor gagal. Periksa koneksi lalu coba lagi. Tidak ada data yang tersimpan.');
    }
    setBusy(false);
  };

  const generateAllBulk = async () => {
    setQrBusy(true); setFail(null); setNote(null);
    try {
      let nextCards = cards;
      if (missingRows.length > 0) {
        const created = await generateMissingQrCards(missingRows);
        nextCards = [...cards, ...created];
        setCards(nextCards);
        setMissingRows([]);
      }
      if (nextCards.length === 0) {
        setNote('Belum ada kartu QR yang siap dibuat.');
      } else {
        await downloadCards(nextCards);
        setNote(`${nextCards.length} kartu QR massal berhasil dibuat.`);
      }
    } catch {
      setFail('Gagal membuat QR massal. Coba lagi.');
    }
    setQrBusy(false);
  };

  const targetLabel = selectedFolder
    ? (getClassFolder(selectedFolder)?.label ?? `Kelas ${selectedFolder}`)
    : selectedLevel
      ? `Jenjang ${selectedLevel}`
      : 'Semua Murid Aktif';

  const loadSavedQr = async () => {
    setQrBusy(true); setFail(null); setNote(null);
    try {
      const all = await listQrCards();
      const filtered = all.filter((c) => {
        if (selectedFolder) return classFolderOf(c.className) === selectedFolder;
        if (selectedLevel) return levelOf(c.className) === selectedLevel;
        return true;
      });
      setCards(filtered);
      setMissingRows([]);
      setCardSource('saved');
      setSavedLabel(targetLabel);
      if (filtered.length === 0) setNote(`Belum ada QR tersimpan untuk ${targetLabel}.`);
    } catch {
      setFail('Gagal memuat daftar QR murid.');
    }
    setQrBusy(false);
  };

  const downloadSingle = async (card: Card) => {
    setFail(null);
    try {
      await downloadQr(card);
    } catch {
      setFail(`Gagal mengunduh QR untuk ${card.studentName}.`);
    }
  };

  const totalReady = cards.length + missingRows.length;

  return (
    <ScrollView contentContainerStyle={s.wrap}>
      <Text style={s.title}>Impor murid dari Excel / CSV</Text>
      <Text style={s.hint}>Kolom: nis, nama_murid, panggilan, kelas, nama_wali, hubungan, no_hp. File .xlsx (Excel) atau CSV. Di Excel, format kolom nis sebagai Teks agar angka 0 di depan tidak hilang. Jika ada satu baris salah, tidak ada yang tersimpan.</Text>

      <Panel>
        <Btn icon="cloud-upload-outline" label={busy ? 'Memproses…' : 'Pilih file Excel / CSV'} onPress={pick} disabled={busy || qrBusy} />
        {Platform.OS === 'web' && (
          <Btn icon="download-outline" label="Unduh template Excel" tone={colors.line} onPress={downloadTemplate} disabled={busy || qrBusy} />
        )}
      </Panel>

      <Panel>
        <Text style={s.section}>Muat QR Per Kelas</Text>
        <View style={s.chips}>
          <Pressable
            accessibilityRole="button"
            style={[s.chip, selectedLevel === null && s.chipActive]}
            onPress={() => { setSelectedLevel(null); setSelectedFolder(null); }}
          >
            <Text style={[s.chipText, selectedLevel === null && s.chipTextActive]}>Semua</Text>
          </Pressable>
          {LEVELS.map((lvl) => {
            const on = selectedLevel === lvl;
            return (
              <Pressable
                key={lvl}
                accessibilityRole="button"
                style={[s.chip, on && s.chipActive]}
                onPress={() => { setSelectedLevel(lvl); setSelectedFolder(null); }}
              >
                <Text style={[s.chipText, on && s.chipTextActive]}>{lvl}</Text>
              </Pressable>
            );
          })}
        </View>

        {selectedLevel && (
          <View style={s.chips}>
            <Pressable
              accessibilityRole="button"
              style={[s.chip, selectedFolder === null && s.chipActive]}
              onPress={() => setSelectedFolder(null)}
            >
              <Text style={[s.chipText, selectedFolder === null && s.chipTextActive]}>Semua {selectedLevel}</Text>
            </Pressable>
            {LEVEL_META[selectedLevel].folders.map((folder) => {
              const on = selectedFolder === folder.id;
              return (
                <Pressable
                  key={folder.id}
                  accessibilityRole="button"
                  style={[s.chip, on && s.chipActive]}
                  onPress={() => setSelectedFolder(folder.id)}
                >
                  <Text style={[s.chipText, on && s.chipTextActive]}>{folder.label}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Btn
          icon="albums-outline"
          label={qrBusy ? 'Memuat…' : `Muat QR (${targetLabel})`}
          tone={colors.line}
          onPress={loadSavedQr}
          disabled={busy || qrBusy}
        />
      </Panel>

      {fail && <Text style={s.err}>{fail}</Text>}
      {note && <Text style={s.ok}>{note}</Text>}

      {out?.kind === 'done' && (
        <Panel>
          <Text style={s.ok}>
            Impor selesai. {out.total} murid tersimpan ({out.newlyIssued} QR baru diterbitkan).
          </Text>
          {missingRows.length > 0 && (
            <Text style={s.hint}>
              {missingRows.length} murid belum punya token QR tersimpan dan akan otomatis diterbitkan saat generate QR massal.
            </Text>
          )}
          <Btn
            icon="qr-code-outline"
            label={qrBusy ? 'Membuat QR massal…' : `Generate QR Massal (${totalReady} kartu)`}
            onPress={generateAllBulk}
            disabled={qrBusy || totalReady === 0}
          />
        </Panel>
      )}

      {cardSource === 'saved' && cards.length > 0 && (
        <Panel>
          <Text style={s.section}>QR Massal — {savedLabel}</Text>
          <Text style={s.hint}>{cards.length} kartu QR siap dicetak atau diunduh sekaligus.</Text>
          <Btn
            icon="qr-code-outline"
            label={qrBusy ? 'Membuat QR massal…' : `Generate QR Massal (${cards.length} kartu)`}
            onPress={generateAllBulk}
            disabled={qrBusy}
          />
        </Panel>
      )}

      {out && out.kind !== 'done' && (
        <Panel>
          <Text style={s.err}>Impor dibatalkan. Perbaiki baris berikut lalu coba lagi:</Text>
          {out.errors.map((e, i) => <Text key={i} style={s.err}>{e.row === 0 ? 'Header' : `Baris ${e.row}`}: {e.message}</Text>)}
        </Panel>
      )}

      {cards.length > 0 && (
        <View style={s.previewWrap}>
          <Text style={s.section}>Preview Kartu QR ({cards.length})</Text>
          <View style={s.grid}>
            {cards.map((card) => (
              <View key={card.nis} style={s.card}>
                <View style={s.qrBox}>
                  <QRCode value={card.token} size={120} backgroundColor="#FFFFFF" color="#0A0A0B" />
                </View>
                <Text style={s.cardName} numberOfLines={2}>{card.studentName}</Text>
                <Text style={s.cardMeta}>Kelas {card.className} · NIS {card.nis}</Text>
                <Btn icon="download-outline" label="Unduh" onPress={() => downloadSingle(card)} />
              </View>
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 16, gap: 12, paddingBottom: 32, backgroundColor: colors.bg },
  title: { fontSize: 24, fontWeight: '700', color: colors.ink, fontFamily: fonts.display },
  section: { fontSize: 18, fontWeight: '800', color: colors.ink },
  hint: { fontSize: 15, color: colors.muted },
  ok: { fontSize: 16, fontWeight: '700', color: colors.ok },
  err: { fontSize: 16, color: colors.danger },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: radius, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, justifyContent: 'center' },
  chipActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  chipTextActive: { color: colors.onBright },
  previewWrap: { gap: 10, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { ...glass, borderRadius: radius, padding: 14, width: 210, gap: 8, alignItems: 'center' },
  qrBox: { backgroundColor: '#FFFFFF', padding: 10, borderRadius: 12 },
  cardName: { fontSize: 15, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  cardMeta: { fontSize: 13, color: colors.muted, textAlign: 'center' },
});
