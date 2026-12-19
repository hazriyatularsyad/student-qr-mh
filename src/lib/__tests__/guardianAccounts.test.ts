import { createGuardianAccounts, listStudents } from '@/lib/admin';
import { ACCOUNT_CHUNK, confirmMakeAccounts, createAccountsInChunks } from '@/lib/guardianAccounts';
import { downloadPins } from '@/lib/qrDownload';

jest.mock('@/lib/admin');
jest.mock('@/lib/qrDownload');
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/confirm', () => ({ confirmAction: (_t: string, _m: string, yes: () => void) => yes() }));

const slip = (nis: string) => ({ nis, student_name: `Murid ${nis}`, class_name: '3-A', pin: '123456' });
const stu = (nis: string, cls: string, is_active = true) => ({ nis, full_name: nis, nickname: null, class_name: cls, photo_url: null, is_active });
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  jest.clearAllMocks();
  (createGuardianAccounts as jest.Mock).mockImplementation(async (nis: string[]) => ({ created: nis.map(slip), failed: [] }));
});

test('splits a big school into requests of at most ACCOUNT_CHUNK students', async () => {
  const nis = Array.from({ length: 250 }, (_, i) => String(i));
  const r = await createAccountsInChunks(nis);
  const calls = (createGuardianAccounts as jest.Mock).mock.calls.map((c) => c[0].length);
  expect(calls).toEqual([ACCOUNT_CHUNK, ACCOUNT_CHUNK, 50]);
  expect(r.created).toHaveLength(250);
  expect(r.stopped).toBe(false);
});

test('keeps the PINs already made when a later batch fails', async () => {
  (createGuardianAccounts as jest.Mock)
    .mockImplementationOnce(async (nis: string[]) => ({ created: nis.map(slip), failed: [] }))
    .mockRejectedValueOnce(new Error('timeout'));
  const r = await createAccountsInChunks(Array.from({ length: 150 }, (_, i) => String(i)));
  expect(r.created).toHaveLength(ACCOUNT_CHUNK);
  expect(r.stopped).toBe(true);
});

test('only the picked, active students get accounts, and their slips print', async () => {
  (listStudents as jest.Mock).mockResolvedValue([stu('1', '3-A'), stu('2', '3-B'), stu('3', '7-A'), stu('4', '3-A', false)]);
  const setMsg = jest.fn();
  confirmMakeAccounts('Kelas 3', (s) => s.class_name.startsWith('3'), setMsg);
  await settle();
  expect(createGuardianAccounts).toHaveBeenCalledWith(['1', '2']);
  expect(downloadPins).toHaveBeenCalledWith([slip('1'), slip('2')]);
  expect(setMsg).toHaveBeenLastCalledWith('2 akun wali Kelas 3 dibuat.');
});

test('a stopped run still prints what was made and says to press again', async () => {
  (listStudents as jest.Mock).mockResolvedValue(Array.from({ length: 150 }, (_, i) => stu(String(i), '3-A')));
  (createGuardianAccounts as jest.Mock)
    .mockImplementationOnce(async (nis: string[]) => ({ created: nis.map(slip), failed: [] }))
    .mockRejectedValueOnce(new Error('timeout'));
  const setMsg = jest.fn();
  confirmMakeAccounts('SD', () => true, setMsg);
  await settle(); await settle();
  expect((downloadPins as jest.Mock).mock.calls[0][0]).toHaveLength(ACCOUNT_CHUNK);
  expect(setMsg.mock.calls.at(-1)[0]).toMatch(/tekan lagi/);
});
