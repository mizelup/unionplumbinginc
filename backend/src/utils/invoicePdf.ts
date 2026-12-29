import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';

// Datos que necesita el PDF (el servicio los arma; este archivo no toca la base de datos)
export interface InvoicePdfData {
  code: string;                 // FAC-0009
  kind: 'customer' | 'materials';
  statusLabel: string;
  orderCode: string;            // WO-0013
  orderName: string;
  place: string | null;
  orderGroup: string | null;
  issuedAt: Date | string;
  dueDate: string | null;       // YYYY-MM-DD
  paidAt: Date | string | null;
  amount: number | null;        // precio de la orden (cliente)
  hours: number | null;
  assignedTo: string | null;
  assignedAt: Date | string | null;
  items: { name: string; quantity: number; unit_price: number }[];
  profit: number | null;        // solo se manda a quien puede verla (admin)
  party: {                      // a quién se factura (cliente)
    name: string | null; contact: string | null; address: string | null;
    phone: string | null; email: string | null;
  } | null;
}

const TZ = 'America/El_Salvador';
const BLUE = '#1d4ed8';
const INK = '#0f172a';
const MUTED = '#64748b';
const LINE = '#e2e8f0';
const SOFT = '#eff6ff';
const M = 48;                    // margen
const W = 595.28 - M * 2;        // ancho útil

const money = (n: number | null) =>
  n === null ? 'Pendiente de definir' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const fmtDate = (d: Date | string | null) =>
  d ? new Date(d).toLocaleDateString('es', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' }) : '-';
// "YYYY-MM-DD" ya es una fecha de calendario: no se mueve por zona horaria
const fmtDay = (s: string | null) =>
  s ? new Date(`${s}T12:00:00Z`).toLocaleDateString('es', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }) : '-';
const fmtDateTime = (d: Date | string | null) =>
  d ? new Date(d).toLocaleString('es', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';

const LOGO = path.resolve(process.cwd(), 'assets', 'logooo.jpeg');

export function buildInvoicePdf(d: InvoicePdfData): PDFKit.PDFDocument {
  const doc = new PDFDocument({
    size: 'A4', margin: M,
    info: { Title: `${d.code} - Union Plumbing`, Author: 'Union Plumbing' },
  });

  // ---------- Encabezado
  if (fs.existsSync(LOGO)) doc.image(LOGO, M, 40, { fit: [120, 64] });
  else doc.font('Helvetica-Bold').fontSize(16).fillColor(INK).text('Union Plumbing', M, 48);

  doc.font('Helvetica-Bold').fontSize(24).fillColor(BLUE).text(d.kind === 'customer' ? 'FACTURA' : 'FACTURA INTERNA', M, 44, { width: W, align: 'right' });
  doc.font('Helvetica').fontSize(11).fillColor(INK).text(d.code, M, 74, { width: W, align: 'right' });
  doc.fontSize(9).fillColor(MUTED).text(d.kind === 'customer' ? 'Cliente' : 'Materiales y horas', M, 90, { width: W, align: 'right' });

  doc.moveTo(M, 116).lineTo(M + W, 116).strokeColor(LINE).lineWidth(1).stroke();

  // ---------- Datos en dos columnas
  let y = 130;
  const colX = [M, M + W / 2 + 10];
  const colW = W / 2 - 10;
  const field = (label: string, value: string, col: 0 | 1, row: number, top: number) => {
    const fy = top + row * 40;
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(MUTED).text(label.toUpperCase(), colX[col], fy, { width: colW, characterSpacing: 0.5 });
    doc.font('Helvetica').fontSize(11).fillColor(INK).text(value || '-', colX[col], fy + 12, { width: colW, lineBreak: false, ellipsis: true });
  };

  const rows: [string, string][][] = [];
  rows.push([['Orden', `${d.orderCode} - ${d.orderName}`], ['Propiedad', d.place ?? '-']]);
  rows.push([['Grupo que hizo el trabajo', d.orderGroup ?? '-'], ['Emitida', fmtDate(d.issuedAt)]]);
  if (d.kind === 'customer') {
    rows.push([['Estado', d.statusLabel], ['Vence', fmtDay(d.dueDate)]]);
    if (d.paidAt) rows.push([['Pagada', fmtDateTime(d.paidAt)], ['', '']]);
  } else {
    rows.push([['Horas del grupo', d.hours === null ? '-' : `${d.hours} h`], ['Método de pago', 'Cash']]);
    rows.push([['Asignada a', d.assignedTo ?? 'Sin asignar'], ['Fecha de asignación', d.assignedAt ? fmtDateTime(d.assignedAt) : '-']]);
  }
  rows.forEach((r, i) => {
    r.forEach(([label, value], c) => { if (label) field(label, value, c as 0 | 1, i, y); });
  });
  y += rows.length * 40 + 6;

  // ---------- Facturar a (cliente)
  if (d.kind === 'customer' && d.party) {
    const lines = [d.party.name, d.party.contact && `Encargado: ${d.party.contact}`, d.party.address, d.party.phone, d.party.email].filter(Boolean) as string[];
    const h = 30 + lines.length * 14;
    doc.roundedRect(M, y, W, h, 8).fillColor('#f8fafc').fill();
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(MUTED).text('FACTURAR A', M + 14, y + 10, { characterSpacing: 0.5 });
    lines.forEach((l, i) => {
      doc.font(i === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(10).fillColor(INK).text(l, M + 14, y + 24 + i * 14, { width: W - 28, lineBreak: false, ellipsis: true });
    });
    y += h + 16;
  }

  // ---------- Tabla
  const ensure = (need: number) => { if (y + need > 770) { doc.addPage(); y = M; } };
  const header = (cols: { t: string; w: number; a: 'left' | 'right' }[]) => {
    ensure(40);
    doc.rect(M, y, W, 22).fillColor(SOFT).fill();
    let x = M;
    cols.forEach((c) => {
      doc.font('Helvetica-Bold').fontSize(8).fillColor(MUTED).text(c.t.toUpperCase(), x + 8, y + 7, { width: c.w - 16, align: c.a, characterSpacing: 0.4 });
      x += c.w;
    });
    y += 22;
  };
  const row = (cols: { w: number; a: 'left' | 'right' }[], cells: string[], bold = false) => {
    ensure(26);
    let x = M;
    cells.forEach((cell, i) => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10).fillColor(INK).text(cell, x + 8, y + 8, { width: cols[i].w - 16, align: cols[i].a, lineBreak: false, ellipsis: true });
      x += cols[i].w;
    });
    y += 26;
    doc.moveTo(M, y).lineTo(M + W, y).strokeColor(LINE).lineWidth(0.5).stroke();
  };

  const itemsTotal = d.items.reduce((s, it) => s + it.quantity * it.unit_price, 0);
  doc.font('Helvetica-Bold').fontSize(12).fillColor(INK).text(
    d.kind === 'customer' ? 'Materiales utilizados' : `Materiales (${d.items.length})`, M, y,
  );
  y += 20;

  if (d.items.length === 0) {
    doc.font('Helvetica').fontSize(10).fillColor(MUTED).text('Esta orden no usó materiales.', M, y);
    y += 24;
  } else if (d.kind === 'customer') {
    // El cliente ve que se llevo, no los precios internos: los materiales van incluidos en el precio del servicio
    const cols = [{ t: 'Producto', w: W - 90, a: 'left' as const }, { t: 'Cant.', w: 90, a: 'right' as const }];
    header(cols);
    d.items.forEach((it) => row(cols, [it.name, String(it.quantity)]));
    doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text('Los materiales están incluidos en el precio del servicio.', M, y + 6);
    y += 26;
  } else {
    const cols = [
      { t: 'Producto', w: W - 270, a: 'left' as const }, { t: 'Cant.', w: 60, a: 'right' as const },
      { t: 'Precio', w: 100, a: 'right' as const }, { t: 'Subtotal', w: 110, a: 'right' as const },
    ];
    header(cols);
    d.items.forEach((it) => row(cols, [it.name, String(it.quantity), money(it.unit_price), money(it.quantity * it.unit_price)]));
    row(cols, ['Total materiales', '', '', money(itemsTotal)], true);
    if (d.profit !== null) {
      doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(`Ganancia de estos materiales: ${money(d.profit)}`, M, y + 8);
      y += 26;
    }
  }

  // ---------- Total
  ensure(90);
  y += 10;
  const total = d.kind === 'customer' ? d.amount : itemsTotal;
  const bw = 230;
  doc.roundedRect(M + W - bw, y, bw, 58, 10).fillColor(SOFT).fill();
  doc.font('Helvetica-Bold').fontSize(9).fillColor(MUTED).text(d.kind === 'customer' ? 'TOTAL DE LA FACTURA' : 'TOTAL MATERIALES', M + W - bw + 16, y + 12, { characterSpacing: 0.5 });
  doc.font('Helvetica-Bold').fontSize(total === null ? 13 : 22).fillColor(BLUE).text(money(total), M + W - bw + 16, y + 28, { width: bw - 32, lineBreak: false });
  if (d.kind === 'customer' && d.statusLabel === 'Pagada') {
    doc.font('Helvetica-Bold').fontSize(14).fillColor('#16a34a').text('PAGADA', M, y + 20, { characterSpacing: 2 });
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(fmtDate(d.paidAt), M, y + 38);
  }

  // ---------- Pie en todas las paginas
  doc.font('Helvetica').fontSize(8).fillColor('#94a3b8').text(
    `Union Plumbing - Documento generado el ${fmtDateTime(new Date())}`, M, 780, { width: W, align: 'center', lineBreak: false },
  );

  return doc;
}
