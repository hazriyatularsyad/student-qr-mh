import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import QRCode from 'qrcode';
import { buildCardsHtml, buildPinsHtml, type Card, type PinSlip } from '@/lib/cards';

export const qrFileName = (nis: string) => `qr-${nis}.png`;

function saveInBrowser(dataUrl: string, filename: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function printInBrowser(html: string) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) { frame.remove(); throw new Error('print frame unavailable'); }
  doc.open();
  doc.write(html);
  doc.close();
  win.focus();
  win.print();
  setTimeout(() => frame.remove(), 60_000);
}

// Browser: save a PNG. Phone: a one-card PDF through the share sheet (Save to Files / send).
export async function downloadQr(card: Card, platform: string = Platform.OS, save: (url: string, name: string) => void = saveInBrowser) {
  if (platform === 'web') {
    save(await QRCode.toDataURL(card.token, { width: 720, margin: 2 }), qrFileName(card.nis));
    return;
  }
  const { uri } = await Print.printToFileAsync({ html: await buildCardsHtml([card]) });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
}

// Bulk QR cards: print dialog ("Save as PDF") in browser, PDF share sheet on phones.
export async function downloadCards(
  cards: Card[],
  platform: string = Platform.OS,
  printHtml: (html: string) => void = printInBrowser,
): Promise<void> {
  if (cards.length === 0) return;
  const html = await buildCardsHtml(cards);
  if (platform === 'web') {
    printHtml(html);
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'kartu-qr-murid.pdf' });
}

// Guardian PIN slips: same print/share path as the bulk QR cards.
export async function downloadPins(
  rows: PinSlip[],
  platform: string = Platform.OS,
  printHtml: (html: string) => void = printInBrowser,
): Promise<void> {
  if (rows.length === 0) return;
  const html = buildPinsHtml(rows);
  if (platform === 'web') {
    printHtml(html);
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'pin-wali.pdf' });
}
