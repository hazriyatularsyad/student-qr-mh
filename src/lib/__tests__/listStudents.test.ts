import { listStudents } from '@/lib/admin';

const ranges: [number, number][] = [];
const total = 2300; // more than two server pages of 1000
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => {
      const q: Record<string, unknown> = {};
      q.select = () => q; q.order = () => q; q.or = () => q;
      q.range = (a: number, b: number) => {
        ranges.push([a, b]);
        const n = Math.max(0, Math.min(b, total - 1) - a + 1);
        return Promise.resolve({ data: Array.from({ length: n }, (_, i) => ({ nis: String(a + i) })), error: null });
      };
      return q;
    },
  },
}));

test('fetches every student, not just the first page', async () => {
  const rows = await listStudents();
  expect(rows).toHaveLength(total);
  expect(ranges).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
});
