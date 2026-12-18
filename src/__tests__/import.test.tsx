import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';
import Import from '@/app/(admin)/import';
import { importStudents, issueQr, listQrCards } from '@/lib/admin';
import { downloadCards } from '@/lib/qrDownload';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('react-native-qrcode-svg', () => 'QRCode');
jest.mock('@/lib/admin');
jest.mock('@/lib/qrDownload');
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const H = 'nis,nama_murid,panggilan,kelas,nama_wali,hubungan,no_hp';
const CSV = `${H}\n001,Aksa Pratama,Aksa,3-A,Rina,Ibu,0811\n002,Budi Santoso,Budi,3-B,Dedi,Ayah,0812\n`;

beforeEach(() => {
  jest.clearAllMocks();
  (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///students.csv' }],
  });
  global.fetch = jest.fn(async () => ({ text: async () => CSV })) as unknown as typeof fetch;
});

test('imports CSV then generates bulk QR cards for all imported students', async () => {
  (importStudents as jest.Mock).mockResolvedValue({
    ok: true,
    issued: [{ nis: '001', student_name: 'Aksa Pratama', class_name: '3-A', token: 'a'.repeat(64) }],
  });
  (listQrCards as jest.Mock).mockResolvedValue([
    { nis: '002', studentName: 'Budi Santoso', className: '3-B', token: 'b'.repeat(64) },
  ]);
  (downloadCards as jest.Mock).mockResolvedValue(undefined);

  await render(<Import />);
  await fireEvent.press(screen.getByText('Pilih file Excel / CSV'));

  expect(await screen.findByText(/2 murid tersimpan/)).toBeTruthy();
  expect(screen.getByText('Aksa Pratama')).toBeTruthy();
  expect(screen.getByText('Budi Santoso')).toBeTruthy();

  await fireEvent.press(screen.getByText('Generate QR Massal (2 kartu)'));
  await waitFor(() => expect(downloadCards).toHaveBeenCalledWith([
    { nis: '001', studentName: 'Aksa Pratama', className: '3-A', token: 'a'.repeat(64) },
    { nis: '002', studentName: 'Budi Santoso', className: '3-B', token: 'b'.repeat(64) },
  ]));
});

test('issues missing QR tokens automatically when generating bulk QR after import', async () => {
  (importStudents as jest.Mock).mockResolvedValue({ ok: true, issued: [] });
  (listQrCards as jest.Mock).mockResolvedValue([
    { nis: '001', studentName: 'Aksa Pratama', className: '3-A', token: 'a'.repeat(64) },
  ]);
  (issueQr as jest.Mock).mockResolvedValue('c'.repeat(64));
  (downloadCards as jest.Mock).mockResolvedValue(undefined);

  await render(<Import />);
  await fireEvent.press(screen.getByText('Pilih file Excel / CSV'));

  expect(await screen.findByText(/1 murid belum punya token QR/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Generate QR Massal (2 kartu)'));

  await waitFor(() => expect(issueQr).toHaveBeenCalledWith('002', 'Dedi', 'Ayah', '0812'));
  expect(downloadCards).toHaveBeenCalledWith([
    { nis: '001', studentName: 'Aksa Pratama', className: '3-A', token: 'a'.repeat(64) },
    { nis: '002', studentName: 'Budi Santoso', className: '3-B', token: 'c'.repeat(64) },
  ]);
});

test('loads saved QR cards filtered by selected level and class', async () => {
  (listQrCards as jest.Mock).mockResolvedValue([
    { nis: '000', studentName: 'Nadia Putri', className: 'TK-A', token: 't'.repeat(64) },
    { nis: '001', studentName: 'Aksa Pratama', className: '3-A', token: 'a'.repeat(64) },
    { nis: '002', studentName: 'Citra Lestari', className: '1-A', token: 'b'.repeat(64) },
  ]);
  (downloadCards as jest.Mock).mockResolvedValue(undefined);

  await render(<Import />);
  await fireEvent.press(screen.getByText('SD'));
  await fireEvent.press(screen.getByText('Kelas 3'));
  await fireEvent.press(screen.getByText('Muat QR (Kelas 3)'));

  expect(await screen.findByText('QR Massal — Kelas 3')).toBeTruthy();
  expect(screen.getByText('Aksa Pratama')).toBeTruthy();
  expect(screen.queryByText('Citra Lestari')).toBeNull();
  expect(screen.queryByText('Nadia Putri')).toBeNull();

  await fireEvent.press(screen.getByText('Generate QR Massal (1 kartu)'));
  await waitFor(() => expect(downloadCards).toHaveBeenCalledWith([
    { nis: '001', studentName: 'Aksa Pratama', className: '3-A', token: 'a'.repeat(64) },
  ]));
});

test('reads an .xlsx file through the same validation', async () => {
  const xlsx = readFileSync(join(__dirname, '../../public/template-murid.xlsx'));
  (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///murid.xlsx', name: 'murid.xlsx' }],
  });
  global.fetch = jest.fn(async () => ({
    arrayBuffer: async () => xlsx.buffer.slice(xlsx.byteOffset, xlsx.byteOffset + xlsx.byteLength),
  })) as unknown as typeof fetch;
  (importStudents as jest.Mock).mockResolvedValue({ ok: true, issued: [] });
  (listQrCards as jest.Mock).mockResolvedValue([]);

  await render(<Import />);
  await fireEvent.press(screen.getByText('Pilih file Excel / CSV'));

  expect(await screen.findByText(/2 murid tersimpan/)).toBeTruthy();
  expect((importStudents as jest.Mock).mock.calls[0][0][0]).toMatchObject({ nis: '001', nama_murid: 'Aksa Pratama', kelas: '3-A' });
});

test('rejects the old .xls format with a clear message', async () => {
  (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///murid.xls', name: 'murid.xls' }],
  });
  await render(<Import />);
  await fireEvent.press(screen.getByText('Pilih file Excel / CSV'));
  expect(await screen.findByText(/\.xls lama tidak didukung/)).toBeTruthy();
  expect(importStudents).not.toHaveBeenCalled();
});
