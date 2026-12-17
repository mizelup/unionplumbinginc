import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Boxes, ImageOff, Lock, PackageCheck, PackagePlus, Search, Truck as TruckIcon, Users } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatCard } from '../../components/StatCard';
import { trucksApi } from '../../api/trucksApi';
import { ApiError } from '../../api/httpClient';
import { useResource } from '../../hooks/useResource';
import { useDebounce } from '../../hooks/useDebounce';
import { formatDateTime } from '../../utils/format';
import type { StockMovement, TruckItem } from '../../types/truck';
import { LoadTruckModal } from './LoadTruckModal';
import { DeliveryModal } from './DeliveryModal';

type Tab = 'items' | 'movements';

export default function TruckDetailView() {
  const { id = '' } = useParams();
  const fetchTruck = useCallback(() => trucksApi.get(id), [id]);
  const truck = useResource(fetchTruck);
  const reloadTruck = truck.reload;

  const [tab, setTab] = useState<Tab>('items');
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 300);
  const [items, setItems] = useState<TruckItem[] | null>(null);
  const [movements, setMovements] = useState<StockMovement[] | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<'load' | 'deliver' | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    trucksApi
      .items(id, debounced || undefined)
      .then((r) => { if (!cancelled) { setItems(r); setError(''); } })
      .catch((e) => { if (!cancelled) setError(e instanceof ApiError ? e.message : 'Error inesperado'); });
    return () => { cancelled = true; };
  }, [id, debounced, version]);

  useEffect(() => {
    if (tab !== 'movements') return;
    let cancelled = false;
    trucksApi
      .movements(id)
      .then((r) => { if (!cancelled) setMovements(r); })
      .catch(() => { if (!cancelled) setMovements([]); });
    return () => { cancelled = true; };
  }, [id, tab, version]);

  const done = (text: string) => {
    setModal(null);
    setNotice(text);
    setVersion((v) => v + 1);
    void reloadTruck();
  };

  const t = truck.data;
  if (truck.error) return <div className="alert alert--error">{truck.error}</div>;
  if (!t) return <p className="center">Cargando...</p>;

  return (
    <>
      <PageHeader
        title={`Camión ${t.number}`}
        subtitle={t.owners.length ? `Encargado: ${t.owners.map((o) => o.name).join(', ')}` : 'Sin encargado asignado'}
        crumbs={[{ label: 'Bodega y camiones', to: '/bodega' }, { label: `Camión ${t.number}` }]}
        actions={t.can_edit ? (
          <>
            <button className="btn btn--outline" onClick={() => setModal('deliver')} disabled={t.item_count === 0}>
              <PackageCheck size={16} /> Entrega
            </button>
            <button className="btn btn--primary" onClick={() => setModal('load')}>
              <PackagePlus size={16} /> Agregar materiales
            </button>
          </>
        ) : <Badge tone="neutral">Solo lectura</Badge>}
      />

      <div className="stats-grid">
        <StatCard label="Materiales distintos" value={t.item_count} icon={Boxes} tone="blue" />
        <StatCard label="Unidades en el camión" value={t.unit_count} icon={TruckIcon} tone="green" />
        <StatCard label="Encargados" value={t.owners.length} icon={Users} tone="violet" />
      </div>

      {!t.can_edit && (
        <div className="readonly-banner">
          <Lock size={16} /> Solo el administrador y el encargado de este camión pueden modificar su material.
        </div>
      )}

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'items'} className={`tabs__item ${tab === 'items' ? 'active' : ''}`} onClick={() => setTab('items')}>
          Material
        </button>
        <button role="tab" aria-selected={tab === 'movements'} className={`tabs__item ${tab === 'movements' ? 'active' : ''}`} onClick={() => setTab('movements')}>
          Movimientos
        </button>
      </div>

      <section className="panel">
        {notice && <div className="alert alert--success">{notice}</div>}
        {error && <div className="alert alert--error">{error}</div>}

        {tab === 'items' && (
          <>
            <div className="toolbar">
              <div className="toolbar__search">
                <Search size={16} />
                <input placeholder="Buscar por código o nombre" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
            </div>
            {!items ? (
              <div className="skeleton" style={{ height: 200 }} />
            ) : items.length === 0 ? (
              <EmptyState icon={Boxes} title={search ? 'Sin resultados' : 'El camión está vacío'} text={t.can_edit && !search ? 'Usa "Agregar materiales" para cargarlo desde la bodega.' : undefined} />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr><th>Material</th><th>Código</th><th>En el camión</th><th>Quedan en bodega</th></tr>
                  </thead>
                  <tbody>
                    {items.map((i) => (
                      <tr key={i.product_id}>
                        <td>
                          <div className="product-cell">
                            {i.image_url
                              ? <img className="thumb" src={i.image_url} alt="" loading="lazy" />
                              : <span className="thumb thumb--empty"><ImageOff size={18} /></span>}
                            <span className="cell-main">{i.name}</span>
                          </div>
                        </td>
                        <td>{i.code}</td>
                        <td><span className="qty-pill">{i.quantity}</span></td>
                        <td>{i.warehouse_stock === 0 ? <Badge tone="danger">Agotado</Badge> : i.warehouse_stock}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {tab === 'movements' && (
          !movements ? (
            <div className="skeleton" style={{ height: 200 }} />
          ) : movements.length === 0 ? (
            <EmptyState icon={PackageCheck} title="Sin movimientos" text="Aquí verás las cargas y entregas de este camión." />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Fecha</th><th>Tipo</th><th>Material</th><th>Cantidad</th><th>Por</th><th>Nota</th></tr>
                </thead>
                <tbody>
                  {movements.map((m) => (
                    <tr key={m.id}>
                      <td>{formatDateTime(m.created_at)}</td>
                      <td><Badge tone={m.type === 'load' ? 'info' : 'success'}>{m.type === 'load' ? 'Carga' : 'Entrega'}</Badge></td>
                      <td>
                        <div className="cell-main">{m.product_name}</div>
                        <div className="cell-sub">{m.product_code}</div>
                      </td>
                      <td className="cell-main">{m.type === 'load' ? '+' : '−'}{m.quantity}</td>
                      <td>{m.user_name ?? '—'}</td>
                      <td>{m.note ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </section>

      {modal === 'load' && (
        <LoadTruckModal
          truckId={t.id} truckNumber={t.number} onClose={() => setModal(null)}
          onDone={(u) => done(`Se cargaron ${u} unidades al camión y se descontaron de la bodega.`)}
        />
      )}
      {modal === 'deliver' && (
        <DeliveryModal
          truckId={t.id} truckNumber={t.number} onClose={() => setModal(null)}
          onDone={(u) => done(`Entrega registrada: ${u} unidades descargadas del camión.`)}
        />
      )}
    </>
  );
}