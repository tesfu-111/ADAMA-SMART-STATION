import QRCode from 'qrcode';
import type { LanguageCode, StationSettings } from '../types';
import type { GateVehicleSummary } from './api';
import { formatVehicleTypeAndLevel } from './vehicleLevels';

const CARD_WIDTH = 960;
const CARD_HEIGHT = 560;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderVehicleQrCardCanvas(
  vehicle: GateVehicleSummary,
  agencyName = 'Adama City Transport Agency',
  options?: { settings?: Partial<StationSettings>; language?: LanguageCode }
): Promise<HTMLCanvasElement> {
  const token = vehicle.qrToken || vehicle.qrPayload || vehicle.vehicleCode || vehicle.id;
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, token, {
    width: 300,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: { dark: '#064E3B', light: '#FFFFFF' },
  });

  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  // White card base
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Subtle outer border
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, 12, 12, CARD_WIDTH - 24, CARD_HEIGHT - 24, 20);
  ctx.stroke();

  // Header band
  ctx.save();
  drawRoundedRect(ctx, 12, 12, CARD_WIDTH - 24, 98, 20);
  ctx.clip();
  ctx.fillStyle = '#065F46';
  ctx.fillRect(12, 12, CARD_WIDTH - 24, 98);
  ctx.restore();
  // Square off bottom corners of header
  ctx.fillStyle = '#065F46';
  ctx.fillRect(12, 78, CARD_WIDTH - 24, 32);

  // Header text
  ctx.fillStyle = '#ECFDF5';
  ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
  ctx.fillText('ADAMA SMART STATION · ETHIOPIA', 42, 46);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 27px system-ui, -apple-system, sans-serif';
  ctx.fillText('PERMANENT VEHICLE GATE QR ID CARD', 42, 82);

  // Version & verification badge on top-right
  ctx.fillStyle = '#0E7456';
  drawRoundedRect(ctx, CARD_WIDTH - 224, 32, 182, 54, 10);
  ctx.fill();
  ctx.strokeStyle = '#A7F3D0';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 17px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`QR PASS v${vehicle.qrVersion || 1}`, CARD_WIDTH - 133, 65);
  ctx.textAlign = 'left';

  // QR Container on left
  ctx.fillStyle = '#F8FAFC';
  drawRoundedRect(ctx, 42, 136, 336, 362, 16);
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Crisp white square behind the QR code
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 60, 152, 300, 300, 8);
  ctx.fill();

  ctx.drawImage(qrCanvas, 60, 152, 300, 300);

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  const tokenPreview = token.length > 26 ? `${token.slice(0, 14)}...${token.slice(-8)}` : token;
  ctx.fillText(tokenPreview, 210, 478);
  ctx.textAlign = 'left';

  // Vehicle Details on right
  const rightX = 412;
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
  ctx.fillText('PLATE NUMBER', rightX, 158);
  ctx.font = 'bold 38px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(vehicle.registrationNumber, rightX, 198);

  ctx.fillStyle = '#065F46';
  ctx.font = 'bold 21px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(vehicle.vehicleCode || vehicle.id, rightX, 232);

  // Divider
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(rightX, 252);
  ctx.lineTo(CARD_WIDTH - 42, 252);
  ctx.stroke();

  const drawField = (label: string, value: string, x: number, y: number, maxWidth = 496) => {
    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(label.toUpperCase(), x, y);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
    const clipped = value.length > 42 ? `${value.slice(0, 39)}...` : value;
    ctx.fillText(clipped, x, y + 24, maxWidth);
  };

  drawField('Assigned Route', vehicle.assignedRouteName || `Adama → ${vehicle.destination || '—'}`, rightX, 282);
  drawField('Transport Operator', vehicle.companyName || 'Registered Operator', rightX, 342);
  drawField(
    'Vehicle Type & Level',
    `${formatVehicleTypeAndLevel(vehicle.vehicleType, vehicle.vehicleLevel, options?.settings, options?.language || 'en')} · ${vehicle.model} (${vehicle.capacity} seats)`,
    rightX,
    402
  );
  drawField(
    'Assigned Driver',
    vehicle.driverName ? `${vehicle.driverName} (${vehicle.driverLicense || 'Verified'})` : 'Station Pool Driver',
    rightX,
    462
  );

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '12.5px system-ui, -apple-system, sans-serif';
  const issuedDate = (vehicle.qrIssuedAt || vehicle.createdAt || new Date().toISOString()).slice(0, 10);
  ctx.fillText(
    `Issued: ${issuedDate} · Permanent vehicle identification card for Entry & Exit Gate scanning. Do not duplicate.`,
    42,
    528
  );

  return canvas;
}

export async function downloadVehicleQrCardPng(
  vehicle: GateVehicleSummary,
  agencyName = 'Adama City Transport Agency',
  options?: { settings?: Partial<StationSettings>; language?: LanguageCode }
): Promise<void> {
  const canvas = await renderVehicleQrCardCanvas(vehicle, agencyName, options);
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${vehicle.vehicleCode || vehicle.registrationNumber}-qr-card-v${vehicle.qrVersion || 1}.png`;
  a.click();
}

function buildSingleImagePdf(jpegBytes: Uint8Array, imgWidth: number, imgHeight: number): Uint8Array {
  const encoder = new TextEncoder();
  const pageWidth = 612;
  const pageHeight = 396;
  const drawW = 540;
  const drawH = Math.round((drawW * imgHeight) / imgWidth);
  const drawX = Math.round((pageWidth - drawW) / 2);
  const drawY = Math.round((pageHeight - drawH) / 2);

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteLength = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const pushStr = (text: string) => pushBytes(encoder.encode(text));

  // Header + binary marker
  pushStr('%PDF-1.4\n');
  pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  // Obj 1: Catalog
  offsets.push(byteLength);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Obj 2: Pages
  offsets.push(byteLength);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // Obj 3: Page
  offsets.push(byteLength);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // Obj 4: JPEG Image XObject
  offsets.push(byteLength);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // Obj 5: Page Content Stream
  const contentStream = `q\n${drawW} 0 0 ${drawH} ${drawX} ${drawY} cm\n/Im1 Do\nQ\n`;
  offsets.push(byteLength);
  pushStr(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  // Cross-reference table
  const xrefStart = byteLength;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i += 1) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const output = new Uint8Array(byteLength);
  let pos = 0;
  for (const c of chunks) {
    output.set(c, pos);
    pos += c.length;
  }
  return output;
}

export async function downloadVehicleQrCardPdf(
  vehicle: GateVehicleSummary,
  agencyName = 'Adama City Transport Agency',
  options?: { settings?: Partial<StationSettings>; language?: LanguageCode }
): Promise<void> {
  const canvas = await renderVehicleQrCardCanvas(vehicle, agencyName, options);
  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const base64 = jpegDataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const jpegBytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    jpegBytes[i] = binary.charCodeAt(i);
  }

  const pdfBytes = buildSingleImagePdf(jpegBytes, CARD_WIDTH, CARD_HEIGHT);
  const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${vehicle.vehicleCode || vehicle.registrationNumber}-qr-card-v${vehicle.qrVersion || 1}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}