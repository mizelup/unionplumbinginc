import jsPDF from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import logoUrl from '../assets/logo.png';
import { formatDate, formatMoney } from './format';
import type { Product } from '../types/product';

export const REQUEST_PDF_NAME = 'solicitud_materiales.pdf'; // ← cambia el nombre aquí si quieres otro

interface Img { data: string; w: number; h: number }

// Descarga la imagen y la reduce a JPEG pequeño para que el PDF no pese demasiado
async function loadImage(url: string, max: number): Promise<Img | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const bmp = await createImageBitmap(await res.blob());
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    return { data: canvas.toDataURL('image/jpeg', 0.82), w, h };
  } catch {
    return null; // si una imagen falla, la fila sale sin foto y el PDF se genera igual
  }
}

interface Options { items: Product[]; appName: string; requestedBy: string }

export async function downloadRequestPdf({ items, appName, requestedBy }: Options) {
  const [logo, thumbs] = await Promise.all([
    loadImage(logoUrl, 500),
    Promise.all(items.map((p) => (p.image_url ? loadImage(p.image_url, 140) : Promise.resolve(null)))),
  ]);

  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;

  // Encabezado
  let textX = margin;
  if (logo) {
    const h = 20;
    const w = (logo.w / logo.h) * h;
    doc.addImage(logo.data, 'JPEG', margin, 10, w, h);
    textX = margin + w + 6;
  }
  const today = new Date().toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
  doc.setTextColor(17, 24, 39);
  doc.setFont('helvetica', 'bold').setFontSize(17).text('Solicitud de materiales', textX, 17);
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(90);
  doc.text(appName, textX, 22);
  doc.text(`Fecha: ${today}  ·  Solicitado por: ${requestedBy}`, textX, 27);
  doc.setDrawColor(17, 24, 39).setLineWidth(0.5).line(margin, 33, pageW - margin, 33);

  let endY = 40;
  autoTable(doc, {
    startY: 38,
    margin: { left: margin, right: margin, bottom: 22 },
    theme: 'grid',
    head: [['#', 'Imagen', 'Material', 'Stock', 'Precio actual', 'Última compra', 'Proveedor', 'Cant. a ordenar']],
    body: items.map((p, i) => [
      String(i + 1),
      '',
      `${p.name}\n${p.code} · ${p.category_name}`,
      `${p.stock}\n${p.min_stock === null ? 'Sin mínimo' : `Mín. ${p.min_stock}`}`,
      formatMoney(p.purchase_price),
      formatDate(p.purchased_at),
      p.supplier ? `Anterior: ${p.supplier}` : '',
      '',
    ]),
    headStyles: { fillColor: [238, 242, 251], textColor: [17, 24, 39], fontSize: 8, lineColor: [154, 166, 189] },
    styles: { fontSize: 8, cellPadding: 1.8, valign: 'middle', lineColor: [154, 166, 189], lineWidth: 0.2, minCellHeight: 17, textColor: [17, 24, 39] },
    columnStyles: {
      0: { cellWidth: 8 },
      1: { cellWidth: 18 },
      3: { cellWidth: 16 },
      4: { cellWidth: 22 },
      5: { cellWidth: 24 },
      6: { cellWidth: 34, textColor: [110, 110, 110], fontSize: 7 },
      7: { cellWidth: 22 },
    },
    didDrawCell: (d) => {
      if (d.section !== 'body' || d.column.index !== 1) return;
      const img = thumbs[d.row.index];
      if (!img) return;
      const box = 13;
      const ratio = img.w / img.h;
      const w = ratio >= 1 ? box : box * ratio;
      const h = ratio >= 1 ? box / ratio : box;
      doc.addImage(img.data, 'JPEG', d.cell.x + (d.cell.width - w) / 2, d.cell.y + (d.cell.height - h) / 2, w, h);
    },
    didDrawPage: (d) => { endY = d.cursor?.y ?? endY; },
  });

  // Líneas de firma al final
  let y = endY + 16;
  if (y > pageH - 25) { doc.addPage(); y = 30; }
  doc.setFontSize(9).setTextColor(40);
  doc.text('Comprado por: ______________________________', margin, y);
  doc.text('Fecha de compra: ____________________', margin + 85, y);
  doc.text('Firma: ____________________', margin + 150, y);

  // Numeración de páginas
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8).setTextColor(130);
    doc.text(`Página ${i} de ${pages}`, pageW - margin, pageH - 8, { align: 'right' });
  }

  doc.save(REQUEST_PDF_NAME);
}