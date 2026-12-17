import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer, X } from 'lucide-react';
import { Logo } from '../../components/Logo';
import { env } from '../../config/env';
import { useAuth } from '../../hooks/useAuth';
import { formatDate, formatMoney } from '../../utils/format';
import { downloadRequestPdf } from '../../utils/requestPdf';
import type { Product } from '../../types/product';

interface Props {
  items: Product[];
  onClose: () => void;
}

export function RequestReport({ items, onClose }: Props) {
  const { user } = useAuth();

    const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const savePdf = async () => {
    setSaving(true);
    setSaveError('');
    try {
      await downloadRequestPdf({ items, appName: env.APP_NAME, requestedBy: user?.name ?? '' });
    } catch (e) {
      console.error(e);
      setSaveError('No se pudo generar el PDF. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

    useEffect(() => {
    const previousTitle = document.title;
    document.title = 'solicitud_materiales';
    document.body.classList.add('report-open');
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.title = previousTitle;
      document.body.classList.remove('report-open');
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  

  const today = new Date().toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });

  return createPortal(
    <div className="report-overlay">
            <div className="report-toolbar no-print">
        <strong>Vista previa · {items.length} material{items.length === 1 ? '' : 'es'}</strong>
        <div className="row-actions">
          <button className="btn btn--ghost" onClick={onClose}><X size={16} /> Cerrar</button>
          <button className="btn btn--outline" onClick={() => window.print()}>
            <Printer size={16} /> Imprimir
          </button>
          
          <button className="btn btn--primary" onClick={savePdf} disabled={saving}>
            <Download size={16} /> {saving ? 'Generando...' : 'Guardar PDF'}
          </button>
        </div>
      </div>
      {saveError && <div className="alert alert--error no-print" style={{ maxWidth: 900, margin: '0 auto 1rem' }}>{saveError}</div>}

      <div className="report-sheet">
        <header className="report-head">
          <Logo />
          <div>
            <h1>Solicitud de materiales</h1>
            <p>{env.APP_NAME}</p>
            <p>Fecha: {today} · Solicitado por: {user?.name}</p>
          </div>
        </header>

        <table className="report-table">
          <thead>
            <tr>
              <th style={{ width: 28 }}>#</th>
              <th style={{ width: 64 }}>Imagen</th>
              <th>Material</th>
              <th style={{ width: 70 }}>Stock</th>
              <th style={{ width: 84 }}>Precio actual</th>
              <th style={{ width: 90 }}>Última compra</th>
              <th style={{ width: 150 }}>Proveedor</th>
              <th style={{ width: 90 }}>Cantidad a ordenar</th>
            </tr>
          </thead>
          <tbody>
            {items.map((p, i) => (
              <tr key={p.id}>
                <td>{i + 1}</td>
                <td>{p.image_url ? <img src={p.image_url} alt="" /> : <span className="report-noimg" />}</td>
                <td>
                  <strong>{p.name}</strong>
                  <div className="report-sub">{p.code} · {p.category_name}</div>
                </td>
                <td>
                  <strong className={p.stock === 0 ? 'report-danger' : ''}>{p.stock}</strong>
                  <div className="report-sub">{p.min_stock === null ? 'Sin mínimo' : `Mín. ${p.min_stock}`}</div>
                </td>
                <td>{formatMoney(p.purchase_price)}</td>
                <td>{formatDate(p.purchased_at)}</td>
                <td className="report-blank">{p.supplier && <span className="report-sub">Anterior: {p.supplier}</span>}</td>
                <td className="report-blank" />
              </tr>
            ))}
          </tbody>
        </table>

        <footer className="report-foot">
          <div>Comprado por: ______________________________</div>
          <div>Fecha de compra: ____________________</div>
          <div>Firma: ____________________</div>
        </footer>
      </div>
    </div>,
    document.body
  );
}