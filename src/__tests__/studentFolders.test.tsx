import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Students from '@/app/(admin)/students/index';
import LevelStudents from '@/app/(admin)/students/jenjang/[level]';
import GradeStudents from '@/app/(admin)/students/kelas/[grade]';
import { listQrCards, listStudents } from '@/lib/admin';
import { downloadCards } from '@/lib/qrDownload';

const mockPush = jest.fn();
let mockParams: { level?: string; grade?: string } = { level: 'SD', grade: '3' };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/lib/admin');
jest.mock('@/lib/qrDownload');
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const s = (nis: string, name: string, cls: string) => ({ nis, full_name: name, nickname: null, class_name: cls, photo_url: null, is_active: true });
const rows = [
  s('0', 'Nadia Putri', 'TK-A'),
  s('1', 'Aksa Pratama', '3-A'),
  s('2', 'Budi Santoso', '3-B'),
  s('3', 'Citra Lestari', '1-A'),
  s('4', 'Dimas Nugraha', '7-A'),
  s('5', 'Eka Wijaya', '11-IPA'),
];

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { level: 'SD', grade: '3' };
  (listStudents as jest.Mock).mockResolvedValue(rows);
});

test('top-level student screen shows TK, SD, SMP, SMA folders with counts', async () => {
  await render(<Students />);
  expect(await screen.findByLabelText('TK, 1 murid')).toBeTruthy();
  expect(screen.getByLabelText('SD, 3 murid')).toBeTruthy();
  expect(screen.getByLabelText('SMP, 1 murid')).toBeTruthy();
  expect(screen.getByLabelText('SMA, 1 murid')).toBeTruthy();
});

test('pressing a level folder opens that level page', async () => {
  await render(<Students />);
  await fireEvent.press(await screen.findByLabelText('SD, 3 murid'));
  expect(mockPush).toHaveBeenCalledWith('/students/jenjang/SD');
});

test('level page shows class folders inside it and opens class page on press', async () => {
  mockParams = { level: 'SD' };
  await render(<LevelStudents />);
  expect(await screen.findByLabelText('Kelas 3, 2 murid')).toBeTruthy();
  expect(screen.getByLabelText('Kelas 1, 1 murid')).toBeTruthy();
  expect(screen.getByLabelText('Kelas 2, 0 murid')).toBeTruthy();
  expect(screen.queryByText('Dimas Nugraha')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Kelas 3, 2 murid'));
  expect(mockPush).toHaveBeenCalledWith('/students/kelas/3');
});

test('TK level page shows TK A and TK B folders', async () => {
  mockParams = { level: 'TK' };
  await render(<LevelStudents />);
  expect(await screen.findByLabelText('TK A, 1 murid')).toBeTruthy();
  expect(screen.getByLabelText('TK B, 0 murid')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('TK A, 1 murid'));
  expect(mockPush).toHaveBeenCalledWith('/students/kelas/TK-A');
});

test('grade page lists only students from that class folder', async () => {
  mockParams = { grade: '3' };
  await render(<GradeStudents />);
  expect(await screen.findByText('Aksa Pratama')).toBeTruthy();
  expect(screen.getByText('Budi Santoso')).toBeTruthy();
  expect(screen.queryByText('Citra Lestari')).toBeNull();
});

test('TK class page lists TK-A students', async () => {
  mockParams = { grade: 'TK-A' };
  await render(<GradeStudents />);
  expect(await screen.findByText('Nadia Putri')).toBeTruthy();
  expect(screen.queryByText('Aksa Pratama')).toBeNull();
});

test('an empty class page says so instead of showing a blank list', async () => {
  mockParams = { grade: '2' };
  await render(<GradeStudents />);
  expect(await screen.findByText(/Belum ada murid di Kelas 2/i)).toBeTruthy();
});

test('class page can load and download QR cards for that class', async () => {
  mockParams = { grade: '3' };
  const classCards = [
    { nis: '1', studentName: 'Aksa Pratama', className: '3-A', token: 'a'.repeat(64) },
    { nis: '2', studentName: 'Budi Santoso', className: '3-B', token: 'b'.repeat(64) },
  ];
  (listQrCards as jest.Mock).mockResolvedValue(classCards);
  (downloadCards as jest.Mock).mockResolvedValue(undefined);

  await render(<GradeStudents />);
  expect(await screen.findByText('Aksa Pratama')).toBeTruthy();
  await fireEvent.press(screen.getByText('Muat QR Kelas 3'));

  await waitFor(() => expect(listQrCards).toHaveBeenCalledWith(['1', '2']));
  expect(downloadCards).toHaveBeenCalledWith(classCards);
});

test('level and class folders each offer guardian accounts for just that group', async () => {
  await render(<LevelStudents />);
  expect(await screen.findByText('Buat akun wali SD')).toBeTruthy();
  mockParams = { grade: '3' };
  await render(<GradeStudents />);
  expect(await screen.findByText(/Buat akun wali .*3/)).toBeTruthy();
});
