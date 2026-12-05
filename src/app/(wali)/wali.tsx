import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { BentoGrid, Tile, TileLabel } from '@/components/Bento';
import { Btn, Field, Panel } from '@/components/form';
import { confirmAction } from '@/lib/confirm';
import { downloadQr } from '@/lib/qrDownload';
import { changePin, isValidPin, myQr, resetMyQr, type MyQr } from '@/lib/wali';
import { colors, radius } from '@/theme';

export default function WaliHome() {
  const [me, setMe] = useState<MyQr | null>(null);
  const [pin, setPin] = useState({ a: '', b: '' });
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setMe(await myQr()); } catch { setMsg('Gagal memuat data. Coba masuk ulang.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const reset = () => confirmAction(
    'Reset QR?',
    'QR lama langsung tidak berlaku. Simpan atau cetak QR baru setelah ini.',
    async () => {
      try { await resetMyQr(); setMsg('QR baru dibuat. QR lama tidak berlaku lagi.'); await load(); }
      catch { setMsg('Gagal mereset QR.'); }
    },
    'Reset',
  );

  const download = async () => {
    if (!me?.token) return;
    try { await downloadQr({ studentName: me.student_name, className: me.class_name, nis: me.nis, token: me.token }); }
    catch { setMsg('Gagal mengunduh QR.'); }
  };

  const savePin = async () => {
    if (!isValidPin(pin.a)) { setMsg('PIN harus 6 angka.'); return; }
    if (pin.a !== pin.b) { setMsg('Ulangi PIN tidak sama.'); return; }
    try { await changePin(pin.a); setPin({ a: '', b: '' }); setMsg('PIN diganti. Pakai PIN baru saat masuk berikutnya.'); }
    catch { setMsg('Gagal mengganti PIN.'); }
  };

  return (
    <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
      <BentoGrid>
        <Tile span={2}>
          <View>
            <Text style={s.name}>{me?.student_name ?? '...'}</Text>
            <Text style={s.meta}>{me ? `Kelas ${me.class_name}, NIS ${me.nis}` : ''}</Text>
            {me && <Text style={s.meta}>Wali: {me.guardian_name}</Text>}
          </View>
        </Tile>

        <Tile tone="gold" span={2} style={{ gap: 12 }}>
          <TileLabel tone="gold">Kartu QR penjemputan</TileLabel>
          {me && !me.is_active ? (
            <Text style={s.note}>QR ini dicabut oleh sekolah. Hubungi admin sekolah untuk mendapat QR baru.</Text>
          ) : (
            <>
              {me?.token ? (
                <>
                  <View style={s.qrBox}><QRCode value={me.token} size={200} backgroundColor="#FFFFFF" color="#0A0A0B" /></View>
                  <Btn icon="download-outline" label="Unduh QR" onPress={download} />
                </>
              ) : me ? (
                <Text style={s.note}>QR belum bisa ditampilkan. Tekan Reset QR untuk membuat QR baru.</Text>
              ) : null}
              {me && <Btn icon="refresh-outline" label="Reset QR" tone={colors.warn} onPress={reset} />}
            </>
          )}
        </Tile>
      </BentoGrid>

      {msg && <Text style={s.msg}>{msg}</Text>}

      <Panel style={{ marginTop: 6 }}>
        <Text style={s.section}>Ganti PIN</Text>
        <Field placeholder="PIN baru (6 angka)" keyboardType="number-pad" secureTextEntry maxLength={6}
          value={pin.a} onChangeText={(v) => setPin({ ...pin, a: v })} />
        <Field placeholder="Ulangi PIN baru" keyboardType="number-pad" secureTextEntry maxLength={6}
          value={pin.b} onChangeText={(v) => setPin({ ...pin, b: v })} />
        <Btn icon="key-outline" label="Simpan PIN" onPress={savePin} />
      </Panel>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 12, paddingBottom: 32 },
  name: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4, color: colors.ink },
  meta: { fontSize: 14, color: colors.muted },
  qrBox: { alignSelf: 'center', backgroundColor: '#FFFFFF', padding: 14, borderRadius: radius },
  note: { fontSize: 15, lineHeight: 21, color: colors.onBright, fontWeight: '600' },
  msg: { color: colors.gold, fontSize: 15, fontWeight: '700', padding: 6 },
  section: { fontSize: 18, fontWeight: '800', color: colors.ink },
});
