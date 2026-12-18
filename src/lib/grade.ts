export const GRADES = [1, 2, 3, 4, 5, 6] as const;
export type Grade = (typeof GRADES)[number];

export const LEVELS = ['TK', 'SD', 'SMP', 'SMA'] as const;
export type Level = (typeof LEVELS)[number];

export type ClassFolder = {
  id: string;
  label: string;
  level: Level;
  defaultPrefix: string;
  placeholder: string;
};

const gradeFolder = (n: number, level: Exclude<Level, 'TK'>): ClassFolder => ({
  id: String(n),
  label: `Kelas ${n}`,
  level,
  defaultPrefix: `${n}-`,
  placeholder: `Kelas, mis. ${n}-A`,
});

export const LEVEL_META: Record<Level, { label: string; subtitle: string; folders: ClassFolder[] }> = {
  TK: {
    label: 'TK',
    subtitle: 'TK A – TK B',
    folders: [
      { id: 'TK-A', label: 'TK A', level: 'TK', defaultPrefix: 'TK-A', placeholder: 'Kelas, mis. TK-A' },
      { id: 'TK-B', label: 'TK B', level: 'TK', defaultPrefix: 'TK-B', placeholder: 'Kelas, mis. TK-B' },
    ],
  },
  SD: {
    label: 'SD',
    subtitle: 'Kelas 1 – 6',
    folders: [1, 2, 3, 4, 5, 6].map((n) => gradeFolder(n, 'SD')),
  },
  SMP: {
    label: 'SMP',
    subtitle: 'Kelas 7 – 9',
    folders: [7, 8, 9].map((n) => gradeFolder(n, 'SMP')),
  },
  SMA: {
    label: 'SMA',
    subtitle: 'Kelas 10 – 12',
    folders: [10, 11, 12].map((n) => gradeFolder(n, 'SMA')),
  },
};

const ALL_FOLDERS: ClassFolder[] = LEVELS.flatMap((lvl) => LEVEL_META[lvl].folders);

export function isLevel(v: string | undefined): v is Level {
  return !!v && (LEVELS as readonly string[]).includes(v.toUpperCase());
}

export function getClassFolder(folderId: string | undefined): ClassFolder | null {
  if (!folderId) return null;
  const upper = folderId.toUpperCase();
  return ALL_FOLDERS.find((f) => f.id.toUpperCase() === upper) ?? null;
}

// Drops a typed "Kelas" prefix: "Kelas, 3-A" -> "3-A". Class names are stored without it.
export function normalizeClassName(raw: string): string {
  return raw.replace(/^\s*kelas\W*/i, '').trim();
}

// "3-A" -> 3, "Kelas, 3-A" -> 3, "12-IPA" -> 12, "TK" -> null. The grade is the leading number.
export function gradeOf(className: string): number | null {
  const m = /^\s*(\d+)/.exec(normalizeClassName(className));
  return m ? Number(m[1]) : null;
}

const ROMAN_GRADES: Record<string, number> = {
  VII: 7,
  VIII: 8,
  IX: 9,
  X: 10,
  XI: 11,
  XII: 12,
};

// Maps class_name to a ClassFolder.id ("TK-A", "TK-B", "1".."12") or null if unrecognized.
export function classFolderOf(className: string): string | null {
  const clean = normalizeClassName(className);
  const tk = /^tk[\s-]*([ab])(?:$|[\s\d-])/i.exec(clean);
  if (tk) return `TK-${tk[1].toUpperCase()}`;

  const stripped = clean.replace(/^(?:sd|smp|sma)\W*/i, '').trim();
  const num = /^(\d+)/.exec(stripped);
  if (num) {
    const n = Number(num[1]);
    if (n >= 1 && n <= 12) return String(n);
    return null;
  }

  const roman = /^(xii|xi|x|ix|viii|vii)(?:$|[\s-])/i.exec(stripped);
  if (roman) return String(ROMAN_GRADES[roman[1].toUpperCase()]);

  return null;
}

export const CLASS_HINT = 'Kelas tidak dikenali. Contoh: TK-A, 3-A, 7-B, 10-IPA.';

export function levelOf(className: string): Level | null {
  const folder = classFolderOf(className);
  if (folder === 'TK-A' || folder === 'TK-B') return 'TK';
  if (folder !== null) {
    const n = Number(folder);
    if (n >= 1 && n <= 6) return 'SD';
    if (n >= 7 && n <= 9) return 'SMP';
    if (n >= 10 && n <= 12) return 'SMA';
  }
  if (/^tk(?:$|[\s-])/i.test(normalizeClassName(className))) return 'TK';
  return null;
}

export function countByGrade(rows: { class_name: string }[]): Record<Grade, number> {
  const out = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 } as Record<Grade, number>;
  for (const r of rows) {
    const g = gradeOf(r.class_name);
    if (g !== null && g >= 1 && g <= 6) out[g as Grade] += 1;
  }
  return out;
}

export function countByLevel(rows: { class_name: string }[]): Record<Level, number> {
  const out: Record<Level, number> = { TK: 0, SD: 0, SMP: 0, SMA: 0 };
  for (const r of rows) {
    const lvl = levelOf(r.class_name);
    if (lvl) out[lvl] += 1;
  }
  return out;
}

export function countByFolder(rows: { class_name: string }[], level: Level): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of LEVEL_META[level].folders) out[f.id] = 0;
  for (const r of rows) {
    const id = classFolderOf(r.class_name);
    if (id && id in out) out[id] += 1;
  }
  return out;
}
