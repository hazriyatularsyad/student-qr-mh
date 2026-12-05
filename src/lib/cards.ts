import QRCode from 'qrcode';

export type Card = { studentName: string; className: string; nis: string; token: string };

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function buildCardsHtml(cards: Card[]): Promise<string> {
  const items = await Promise.all(cards.map(async (c) => {
    const svg = await QRCode.toString(c.token, { type: 'svg', margin: 1, width: 180 });
    return `<div class="card">${svg}<div class="name">${esc(c.studentName)}</div>` +
      `<div class="meta">Kelas ${esc(c.className)} · NIS ${esc(c.nis)}</div></div>`;
  }));
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:sans-serif;margin:16px}
    .grid{display:flex;flex-wrap:wrap;gap:12px}
    .card{width:230px;border:1px solid #999;border-radius:10px;padding:12px;text-align:center;page-break-inside:avoid}
    .name{font-weight:700;font-size:16px;margin-top:6px}.meta{font-size:13px;color:#444}
  </style></head><body><div class="grid">${items.join('')}</div></body></html>`;
}

export type PinSlip = { nis: string; student_name: string; class_name: string; pin: string };

// Cut-out slips, printed apart from the QR cards so a leaked card photo never carries the PIN.
export function buildPinsHtml(rows: PinSlip[]): string {
  const items = rows.map((r) => `<div class="slip"><div class="name">${esc(r.student_name)}</div>` +
    `<div class="meta">Kelas ${esc(r.class_name)}</div>` +
    `<div class="row">NIS <b>${esc(r.nis)}</b></div><div class="row">PIN <b>${esc(r.pin)}</b></div>` +
    `<div class="hint">Masuk aplikasi penjemputan dengan NIS dan PIN ini. Simpan PIN, jangan dibagikan.</div></div>`);
  return `<!doctype html><html><head><meta charset="utf-8"><title>pin-wali.pdf</title><style>
    body{font-family:sans-serif;margin:16px}
    .grid{display:flex;flex-wrap:wrap;gap:12px}
    .slip{width:230px;border:1px dashed #999;border-radius:10px;padding:12px;page-break-inside:avoid}
    .name{font-weight:700;font-size:16px}.meta{font-size:13px;color:#444;margin-bottom:6px}
    .row{font-size:15px}.row b{font-family:monospace;font-size:18px;letter-spacing:2px}
    .hint{font-size:11px;color:#555;margin-top:6px}
  </style></head><body><div class="grid">${items.join('')}</div></body></html>`;
}
