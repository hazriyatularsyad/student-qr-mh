import { createGuardianAccounts, listStudents, type Student } from '@/lib/admin';
import type { PinSlip } from '@/lib/cards';
import { confirmAction } from '@/lib/confirm';
import { downloadPins } from '@/lib/qrDownload';

// Each request creates its accounts one by one (a password hash each); 100 stays well
// under the edge runtime's 150 s idle timeout, so a big school never loses a batch of PINs.
export const ACCOUNT_CHUNK = 100;

export async function createAccountsInChunks(nis: string[]) {
  const created: PinSlip[] = [];
  const failed: string[] = [];
  for (let i = 0; i < nis.length; i += ACCOUNT_CHUNK) {
    try {
      const r = await createGuardianAccounts(nis.slice(i, i + ACCOUNT_CHUNK));
      created.push(...r.created);
      failed.push(...r.failed);
    } catch {
      return { created, failed, stopped: true };
    }
  }
  return { created, failed, stopped: false };
}

// Logins for the active students `pick` selects whose guardian has none yet; the PIN slips print once, now.
export function confirmMakeAccounts(scope: string, pick: (s: Student) => boolean, setMsg: (m: string) => void) {
  confirmAction(
    `Buat akun wali ${scope}?`,
    `Akun NIS + PIN dibuat untuk wali ${scope} yang belum punya. Lembar PIN langsung dicetak dan tidak bisa dilihat lagi.`,
    async () => {
      setMsg('Membuat akun wali…');
      try {
        const nis = (await listStudents()).filter((s) => s.is_active && pick(s)).map((s) => s.nis);
        const r = await createAccountsInChunks(nis);
        // Print whatever was created, even if a later batch failed: those PINs exist nowhere else.
        if (r.created.length > 0) await downloadPins(r.created);
        if (r.created.length === 0 && r.failed.length === 0 && !r.stopped) { setMsg(`Semua wali ${scope} sudah punya akun.`); return; }
        setMsg(`${r.created.length} akun wali ${scope} dibuat.`
          + (r.failed.length ? ` Gagal: NIS ${r.failed.join(', ')}.` : '')
          + (r.stopped ? ' Proses terhenti karena koneksi; tekan lagi untuk melanjutkan sisanya.' : ''));
      } catch { setMsg('Gagal membuat akun wali.'); }
    },
    'Buat',
  );
}
