import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Reports from '@/app/(admin)/reports';
import { listClasses } from '@/lib/admin';
import { listLogs } from '@/lib/logs';
import { downloadReport } from '@/lib/reportPdf';
import type { LogRow } from '@/lib/types';

jest.mock('@/lib/admin');
jest.mock('@/lib/logs');
jest.mock('@/lib/reportPdf');
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const row: LogRow = {
  id: '1', scanned_at: '2026-11-23T00:10:00Z', status: 'verified', student_nis: '00101',
  student_name: 'Aksa Pratama', class_name: '3-A', guardian_name: 'Rina', relationship: 'Ibu',
  scanner_name: 'Petugas Satu', substitute_name: null, substitute_status: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  (listLogs as jest.Mock).mockResolvedValue([row]);
  (listClasses as jest.Mock).mockResolvedValue(['1-A', '3-A']);
});

test('opens on this month so older logs stay visible, and has no search field', async () => {
  await render(<Reports />);
  await waitFor(() => expect(listLogs).toHaveBeenCalled());
  const f = (listLogs as jest.Mock).mock.calls[0][0];
  expect(f.date).toMatch(/^\d{4}-\d{2}-01$/);
  expect(f.to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(screen.queryByPlaceholderText(/Cari/)).toBeNull();
});

test('date range, class and status dropdowns filter the list and the PDF', async () => {
  await render(<Reports />);
  await fireEvent.changeText(screen.getByLabelText('Dari tanggal'), '2026-11-01');
  await fireEvent.changeText(screen.getByLabelText('Sampai tanggal'), '2026-11-30');
  await fireEvent.press(screen.getByLabelText('Kelas: Semua kelas'));
  await fireEvent.press(await screen.findByText('Kelas 3-A'));
  await fireEvent.press(screen.getByLabelText('Status: Semua status'));
  await fireEvent.press(screen.getByText('Duplikat'));
  await waitFor(() => expect(listLogs).toHaveBeenLastCalledWith({ date: '2026-11-01', to: '2026-11-30', class: '3-A', status: 'duplicate' }));
  await fireEvent.press(screen.getByText(/Unduh PDF/));
  await waitFor(() => expect(downloadReport).toHaveBeenCalledWith(
    [row], { date: '2026-11-01', to: '2026-11-30', kelas: '3-A', status: 'duplicate' }));
});

test('a start date after the end date is refused without querying', async () => {
  await render(<Reports />);
  await waitFor(() => expect(listLogs).toHaveBeenCalled());
  (listLogs as jest.Mock).mockClear();
  await fireEvent.changeText(screen.getByLabelText('Dari tanggal'), '2026-12-10');
  await fireEvent.changeText(screen.getByLabelText('Sampai tanggal'), '2026-12-01');
  expect(await screen.findByText(/tidak boleh setelah/)).toBeTruthy();
  expect(listLogs).not.toHaveBeenCalledWith(expect.objectContaining({ date: '2026-12-10', to: '2026-12-01' }));
});

test('with nothing to export it says so instead of making an empty file', async () => {
  (listLogs as jest.Mock).mockResolvedValue([]);
  await render(<Reports />);
  await fireEvent.press(await screen.findByText(/Unduh PDF/));
  expect(await screen.findByText(/Tidak ada data untuk diunduh/)).toBeTruthy();
  expect(downloadReport).not.toHaveBeenCalled();
});

test('a failed export shows an error', async () => {
  (downloadReport as jest.Mock).mockRejectedValueOnce(new Error('boom'));
  await render(<Reports />);
  await screen.findByText(/Unduh PDF \(1 data\)/);
  await fireEvent.press(screen.getByText(/Unduh PDF/));
  expect(await screen.findByText(/Gagal membuat PDF/)).toBeTruthy();
});

test('jenjang narrows the class list and filters the rows and the PDF', async () => {
  const smp: LogRow = { ...row, id: '2', student_nis: '00701', class_name: '7-B' };
  (listLogs as jest.Mock).mockResolvedValue([row, smp]);
  (listClasses as jest.Mock).mockResolvedValue(['3-A', '7-B']);
  await render(<Reports />);
  await screen.findByText(/Unduh PDF \(2 data\)/);
  await fireEvent.press(screen.getByLabelText('Jenjang: Semua jenjang'));
  await fireEvent.press(screen.getByText('SMP'));
  expect(await screen.findByText(/Unduh PDF \(1 data\)/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Kelas: Semua kelas'));
  expect(screen.getByText('Kelas 7-B')).toBeTruthy();
  expect(screen.queryByText('Kelas 3-A')).toBeNull();
  await fireEvent.press(screen.getByText('Kelas 7-B'));
  await fireEvent.press(screen.getByText(/Unduh PDF/));
  await waitFor(() => expect(downloadReport).toHaveBeenCalledWith(
    [smp], expect.objectContaining({ jenjang: 'SMP', kelas: '7-B' })));
});
