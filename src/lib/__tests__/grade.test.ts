import { classFolderOf, countByFolder, countByGrade, countByLevel, gradeOf, GRADES, levelOf, LEVELS, normalizeClassName } from '@/lib/grade';

test.each([['3-A', 3], ['1-B', 1], [' 6 C', 6], ['12-IPA', 12], ['TK-A', null], ['', null], ['A3', null], ['Kelas, 3-A', 3], ['kelas 5B', 5], ['KELAS 2', 2]])(
  'gradeOf(%p) = %p', (cls, grade) => expect(gradeOf(cls)).toBe(grade));

test('the folders cover grades 1 to 6 and levels TK to SMA', () => {
  expect(GRADES).toEqual([1, 2, 3, 4, 5, 6]);
  expect(LEVELS).toEqual(['TK', 'SD', 'SMP', 'SMA']);
});

test('counts students per grade and ignores classes outside 1-6', () => {
  const rows = [{ class_name: '1-A' }, { class_name: '1-B' }, { class_name: '3-A' }, { class_name: '7-A' }, { class_name: 'TK' }];
  expect(countByGrade(rows)).toEqual({ 1: 2, 2: 0, 3: 1, 4: 0, 5: 0, 6: 0 });
});

test.each([['Kelas, 3-A', '3-A'], ['kelas 5B', '5B'], ['  3-A ', '3-A'], ['3-A', '3-A'], ['TK', 'TK']])(
  'normalizeClassName(%p) = %p', (raw, clean) => expect(normalizeClassName(raw)).toBe(clean));

test.each([
  ['TK-A', 'TK-A', 'TK'],
  ['TK B', 'TK-B', 'TK'],
  ['TK', null, 'TK'],
  ['3-A', '3', 'SD'],
  ['SD 6-B', '6', 'SD'],
  ['7-A', '7', 'SMP'],
  ['VIII-B', '8', 'SMP'],
  ['SMP 9C', '9', 'SMP'],
  ['10-IPA', '10', 'SMA'],
  ['XI-IPS', '11', 'SMA'],
  ['XII-A', '12', 'SMA'],
  ['', null, null],
])('classFolderOf(%p) = %p, levelOf = %p', (cls, folder, level) => {
  expect(classFolderOf(cls)).toBe(folder);
  expect(levelOf(cls)).toBe(level);
});

test('counts students per level and per class folder inside a level', () => {
  const rows = [
    { class_name: 'TK-A' },
    { class_name: 'TK-B' },
    { class_name: '1-A' },
    { class_name: '3-A' },
    { class_name: '3-B' },
    { class_name: '7-A' },
    { class_name: '12-IPA' },
  ];
  expect(countByLevel(rows)).toEqual({ TK: 2, SD: 3, SMP: 1, SMA: 1 });
  expect(countByFolder(rows, 'TK')).toEqual({ 'TK-A': 1, 'TK-B': 1 });
  expect(countByFolder(rows, 'SD')).toEqual({ '1': 1, '2': 0, '3': 2, '4': 0, '5': 0, '6': 0 });
  expect(countByFolder(rows, 'SMP')).toEqual({ '7': 1, '8': 0, '9': 0 });
  expect(countByFolder(rows, 'SMA')).toEqual({ '10': 0, '11': 0, '12': 1 });
});
