import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { groupsApi } from '../../api/groupsApi';
import { invoicesApi } from '../../api/invoicesApi';
import { ApiError } from '../../api/httpClient';
import { useResource } from '../../hooks/useResource';
import { daysToDue, invoiceCode, invoiceStatusInfo, kindLabels } from '../../config/invoices';
import { orderCode } from '../../config/workOrders';
import { formatDate, formatDateTime, formatMoney } from '../../utils/format';
import type { Invoice, InvoiceDetail } from '../../types/invoice';
import { ModalShell } from '../workOrders/ModalShell';

interface Props {
  invoice: Invoice;
  canManage: boolean; // solo admin: pagar, asignar, definir precio
  onClose: () => void;
  onChanged: () => void; // recarga la lista de atrás
}

export function InvoiceDetailModal({ invoice, canManage, onClose, onChanged }: Props) {
  const fetcher = useStableFetcher(invoice.id);
  const { data, loading, error, reload } = useResource(fetcher);
  const groups = useResource(groupsApi.list);

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [groupId, setGroupId] = useState('');
  const [amount, setAmount] = useState('');
  const [confirmPay, setConfirmPay] = useState(false);
  const [downloading, setDownloading] = useState(false);

  // Descarga el PDF desde el servidor (con la sesión del usuario) y lo guarda como FAC-0000.pdf
  const download = async () => {
    setDownloading(true);
    setActionError('');
    try {
      const blob = await invoicesApi.pdf(invoice.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${invoiceCode(invoice.number)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : 'No se pudo descargar el PDF');
    } finally {
      setDownloading(false);
    }
  };

  const inv: InvoiceDetail | null = data;
  const st = inv ? invoiceStatusInfo[inv.status] : invoiceStatusInfo[invoice.status];

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setActionError('');
    try {
      await action();
      await reload();
      onChanged();
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  };

  const days = inv?.kind === 'customer' && inv.status !== 'paid' ? daysToDue(inv.due_date) : null;
  const itemsTotal = inv?.items.reduce((s, it) => s + it.quantity * it.unit_price, 0) ?? 0;

  return (
    <ModalShell title={`${invoiceCode(invoice.number)} · ${kindLabels[invoice.kind]}`} onClose={onClose}>
      {error && <div className="alert alert--error">{error}</div>}
      {actionError && <div className="alert alert--error">{actionError}</div>}
      {loading && !inv && <div className="skeleton" style={{ height: 180 }} />}

      {inv && (
        <>
          <div className="stack" style={{ marginBottom: '1rem' }}>
            <Badge tone={st.tone}>{st.label}</Badge>
            {days !== null && days >= 0 && <Badge tone="neutral">Vence en {days} día{days === 1 ? '' : 's'}</Badge>}
            {days !== null && days < 0 && <Badge tone="danger">Venció hace {-days} día{days === -1 ? '' : 's'}</Badge>}
          </div>

          <dl className="kv">
            <div>
              <dt>Orden</dt>
              <dd><Link to={`/work-orders/${inv.order_id}`}>{orderCode(inv.order_number)} · {inv.order_name}</Link></dd>
            </div>
            <div><dt>Propiedad</dt><dd>{inv.place ?? '—'}</dd></div>
            <div><dt>Grupo que hizo el trabajo</dt><dd>{inv.order_group_name ?? '—'}</dd></div>
            <div><dt>Emitida</dt><dd>{formatDateTime(inv.issued_at)}</dd></div>
            {inv.kind === 'customer' && (
              <>
                <div><dt>Vence</dt><dd>{inv.due_date ? formatDate(inv.due_date) : '—'}</dd></div>
                <div><dt>Precio de la orden</dt><dd><b>{inv.amount === null ? 'Pendiente de definir' : formatMoney(inv.amount)}</b></dd></div>
                {inv.paid_at && <div><dt>Pagada</dt><dd>{formatDateTime(inv.paid_at)}</dd></div>}
              </>
            )}
            {inv.kind === 'materials' && (
              <>
                <div><dt>Horas del grupo</dt><dd><b>{inv.hours ?? '—'} h</b></dd></div>
                <div><dt>Método de pago</dt><dd>Cash</dd></div>
                <div><dt>Asignada a</dt><dd>{inv.group_name ?? 'Sin asignar'}</dd></div>
                {inv.assigned_at && <div><dt>Fecha de asignación</dt><dd>{formatDateTime(inv.assigned_at)}</dd></div>}
              </>
            )}
          </dl>

          {inv.kind === 'customer' && (
            <div className="invoice-total">
              <span>Total de la factura</span>
              <b>{inv.amount === null ? 'Pendiente de definir' : formatMoney(inv.amount)}</b>
            </div>
          )}

          <h4 style={{ margin: '1.1rem 0 0.5rem' }}>Materiales ({inv.items.length})</h4>
          {inv.items.length === 0 ? (
            <p className="cell-sub">Esta orden no usó materiales.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Producto</th><th>Cant.</th><th>Precio</th><th>Subtotal</th></tr>
                </thead>
                <tbody>
                  {inv.items.map((it) => (
                    <tr key={it.id}>
                      <td>{it.name}</td>
                      <td>{it.quantity}</td>
                      <td>{formatMoney(it.unit_price)}</td>
                      <td>{formatMoney(it.quantity * it.unit_price)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={3}><b>Total materiales</b>{inv.kind === 'customer' ? <span className="cell-sub"> (incluidos en el precio)</span> : null}</td>
                    <td><b>{formatMoney(itemsTotal)}</b></td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          {canManage && inv.kind === 'materials' && inv.status === 'assigned' && (
            <p className="cell-sub" style={{ marginTop: '0.5rem' }}>Ganancia de estos materiales: <b>{formatMoney(inv.profit)}</b></p>
          )}

          {canManage && (
            <div className="invoice-actions">
              {inv.kind === 'customer' && inv.amount === null && inv.status !== 'paid' && (
                <div className="invoice-actions__row">
                  <input
                    type="number" min="0" step="0.01" placeholder="Precio de la orden" value={amount}
                    onChange={(e) => setAmount(e.target.value)} aria-label="Precio de la orden"
                  />
                  <button
                    type="button" className="btn btn--primary" disabled={busy || amount === '' || Number(amount) < 0}
                    onClick={() => run(() => invoicesApi.setAmount(inv.id, Number(amount)))}
                  >Guardar precio</button>
                </div>
              )}

              {inv.kind === 'customer' && inv.status !== 'paid' && inv.amount !== null && (
                <button type="button" className="btn btn--primary" disabled={busy} onClick={() => setConfirmPay(true)}>
                  Marcar como pagada
                </button>
              )}
              {inv.kind === 'customer' && inv.status === 'paid' && (
                <button type="button" className="btn btn--outline" disabled={busy} onClick={() => run(() => invoicesApi.unpay(inv.id))}>
                  Volver a pendiente
                </button>
              )}

              {inv.kind === 'materials' && (
                <div className="invoice-actions__row">
                  <select value={groupId} onChange={(e) => setGroupId(e.target.value)} aria-label="Grupo de trabajo">
                    <option value="">{inv.status === 'assigned' ? 'Cambiar de grupo…' : 'Asignar a un grupo…'}</option>
                    {groups.data?.filter((g) => g.id !== inv.group_id).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                  <button
                    type="button" className="btn btn--primary" disabled={busy || !groupId}
                    onClick={() => run(async () => { await invoicesApi.assign(inv.id, groupId); setGroupId(''); })}
                  >{inv.status === 'assigned' ? 'Reasignar' : 'Asignar'}</button>
                  {inv.status === 'assigned' && (
                    <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => run(() => invoicesApi.unassign(inv.id))}>
                      Quitar asignación
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      <div className="form-actions">
        <button type="button" className="btn btn--outline" onClick={download} disabled={downloading || !inv}>
          <Download size={15} /> {downloading ? 'Generando...' : 'Descargar PDF'}
        </button>
        <button type="button" className="btn btn--ghost" onClick={onClose}>Cerrar</button>
      </div>

      {confirmPay && inv && (
        <ConfirmDialog
          title="Marcar como pagada"
          message={`Se registrarán ${formatMoney(inv.amount)} como ganancia en el dashboard.`}
          confirmLabel="Marcar pagada"
          onCancel={() => setConfirmPay(false)}
          onConfirm={() => { setConfirmPay(false); void run(() => invoicesApi.pay(inv.id)); }}
        />
      )}
    </ModalShell>
  );
}

// useResource pide una función estable: una por factura abierta
function useStableFetcher(id: string) {
  return useCallback(() => invoicesApi.get(id), [id]);
}
