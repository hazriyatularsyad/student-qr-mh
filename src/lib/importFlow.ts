import { importStudents, issueQr, listQrCards } from '@/lib/admin';
import type { Card } from '@/lib/cards';
import { parseStudentsCsv, type ImportRow } from '@/lib/csv';
import { downloadCards } from '@/lib/qrDownload';

type Err = { row: number; message: string };
export type ImportOutcome =
  | { kind: 'csv-errors'; errors: Err[] }
  | { kind: 'db-errors'; errors: Err[] }
  | { kind: 'done'; cards: number };

export type ImportDataOutcome =
  | { kind: 'csv-errors'; errors: Err[] }
  | { kind: 'db-errors'; errors: Err[] }
  | { kind: 'done'; total: number; newlyIssued: number; cards: Card[]; missingRows: ImportRow[] };

// Parse -> import (all or nothing) -> print cards for newly issued tokens only.
export async function runImport(csvText: string): Promise<ImportOutcome> {
  const parsed = parseStudentsCsv(csvText);
  if (parsed.errors.length) return { kind: 'csv-errors', errors: parsed.errors };

  const res = await importStudents(parsed.rows);
  if (!res.ok) return { kind: 'db-errors', errors: res.errors };
  if (res.issued.length === 0) return { kind: 'done', cards: 0 };

  await downloadCards(res.issued.map((i) => ({
    studentName: i.student_name, className: i.class_name, nis: i.nis, token: i.token,
  })));
  return { kind: 'done', cards: res.issued.length };
}

// Parse -> import (all or nothing) -> collect both newly issued and existing stored QR cards for bulk generation.
export async function importCsvData(csvText: string): Promise<ImportDataOutcome> {
  const parsed = parseStudentsCsv(csvText);
  if (parsed.errors.length) return { kind: 'csv-errors', errors: parsed.errors };

  const res = await importStudents(parsed.rows);
  if (!res.ok) return { kind: 'db-errors', errors: res.errors };

  const cardByNis = new Map<string, Card>();
  for (const item of res.issued) {
    cardByNis.set(item.nis, {
      nis: item.nis,
      studentName: item.student_name,
      className: item.class_name,
      token: item.token,
    });
  }

  const remainingNis = parsed.rows.map((r) => r.nis).filter((nis) => !cardByNis.has(nis));
  if (remainingNis.length > 0) {
    try {
      const existing = await listQrCards(remainingNis);
      for (const c of existing) cardByNis.set(c.nis, c);
    } catch {
      // Keep newly issued cards even if looking up existing tokens fails.
    }
  }

  const cards: Card[] = [];
  const missingRows: ImportRow[] = [];
  for (const row of parsed.rows) {
    const c = cardByNis.get(row.nis);
    if (c) cards.push(c);
    else missingRows.push(row);
  }

  return {
    kind: 'done',
    total: parsed.rows.length,
    newlyIssued: res.issued.length,
    cards,
    missingRows,
  };
}

// Issues fresh QR tokens for imported rows that do not yet have a stored token.
export async function generateMissingQrCards(rows: ImportRow[]): Promise<Card[]> {
  const generated: Card[] = [];
  for (const r of rows) {
    const token = await issueQr(r.nis, r.nama_wali, r.hubungan, r.no_hp);
    generated.push({ nis: r.nis, studentName: r.nama_murid, className: r.kelas, token });
  }
  return generated;
}
