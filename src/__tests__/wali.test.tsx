import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import WaliHome from '@/app/(wali)/wali';
import { confirmAction } from '@/lib/confirm';
import { downloadQr } from '@/lib/qrDownload';
import { changePin, myQr, resetMyQr } from '@/lib/wali';

jest.mock('react-native-qrcode-svg', () => 'QRCode');
jest.mock('@/lib/confirm');
jest.mock('@/lib/qrDownload');
jest.mock('@/lib/wali', () => ({
  ...jest.requireActual('@/lib/wali'),
  myQr: jest.fn(), resetMyQr: jest.fn(), changePin: jest.fn(),
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const me = { nis: '00101', student_name: 'Aksa Pratama', class_name: '3-A', guardian_name: 'Rina', is_active: true, token: 't'.repeat(64) };

beforeEach(() => {
  jest.clearAllMocks();
  (confirmAction as jest.Mock).mockImplementation((_t, _m, yes: () => void) => yes());
});

test('shows own QR and downloads it', async () => {
  (myQr as jest.Mock).mockResolvedValue(me);
  await render(<WaliHome />);
  expect(await screen.findByText('Aksa Pratama')).toBeTruthy();
  await fireEvent.press(screen.getByText('Unduh QR'));
  await waitFor(() => expect(downloadQr).toHaveBeenCalledWith({ studentName: 'Aksa Pratama', className: '3-A', nis: '00101', token: me.token }));
});

test('reset asks for confirmation, then makes a new QR and reloads', async () => {
  (myQr as jest.Mock).mockResolvedValue(me);
  (resetMyQr as jest.Mock).mockResolvedValue('n'.repeat(64));
  await render(<WaliHome />);
  await fireEvent.press(await screen.findByText('Reset QR'));
  expect(confirmAction).toHaveBeenCalled();
  await waitFor(() => expect(resetMyQr).toHaveBeenCalled());
  expect(await screen.findByText(/QR lama tidak berlaku lagi/)).toBeTruthy();
  expect(myQr).toHaveBeenCalledTimes(2);
});

test('a QR revoked by the school cannot be reset by the guardian', async () => {
  (myQr as jest.Mock).mockResolvedValue({ ...me, is_active: false, token: null });
  await render(<WaliHome />);
  expect(await screen.findByText(/dicabut oleh sekolah/)).toBeTruthy();
  expect(screen.queryByText('Reset QR')).toBeNull();
  expect(screen.queryByText('Unduh QR')).toBeNull();
});

test('change PIN requires 6 matching digits', async () => {
  (myQr as jest.Mock).mockResolvedValue(me);
  (changePin as jest.Mock).mockResolvedValue(undefined);
  await render(<WaliHome />);
  await screen.findByText('Aksa Pratama');
  await fireEvent.changeText(screen.getByPlaceholderText('PIN baru (6 angka)'), '12345');
  await fireEvent.press(screen.getByText('Simpan PIN'));
  expect(await screen.findByText('PIN harus 6 angka.')).toBeTruthy();
  await fireEvent.changeText(screen.getByPlaceholderText('PIN baru (6 angka)'), '123456');
  await fireEvent.changeText(screen.getByPlaceholderText('Ulangi PIN baru'), '123457');
  await fireEvent.press(screen.getByText('Simpan PIN'));
  expect(await screen.findByText('Ulangi PIN tidak sama.')).toBeTruthy();
  expect(changePin).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByPlaceholderText('Ulangi PIN baru'), '123456');
  await fireEvent.press(screen.getByText('Simpan PIN'));
  await waitFor(() => expect(changePin).toHaveBeenCalledWith('123456'));
});
