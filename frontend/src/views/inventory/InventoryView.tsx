import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../../components/ui/PageHeader';
import { PartsInventoryView } from './PartsInventoryView';
import { MachineryView } from './MachineryView';

type Tab = 'parts' | 'machinery';

// Un solo apartado "Inventario" con dos inventarios: piezas (stock) y maquinaria (unidades con código)
export default function InventoryView() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'maquinaria' ? 'machinery' : 'parts';

  const changeTab = (next: Tab) => {
    const p = new URLSearchParams(params);
    if (next === 'machinery') p.set('tab', 'maquinaria'); else p.delete('tab');
    setParams(p, { replace: true });
  };

  return (
    <>
      <PageHeader
        title="Inventario"
        subtitle={tab === 'parts' ? 'Piezas, existencias y precios' : 'Maquinaria y herramientas con código'}
        crumbs={[{ label: 'Inventario' }]}
      />
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'parts'} className={`tabs__item ${tab === 'parts' ? 'active' : ''}`} onClick={() => changeTab('parts')}>
          Piezas
        </button>
        <button role="tab" aria-selected={tab === 'machinery'} className={`tabs__item ${tab === 'machinery' ? 'active' : ''}`} onClick={() => changeTab('machinery')}>
          Maquinaria
        </button>
      </div>
      {tab === 'parts' ? <PartsInventoryView /> : <MachineryView />}
    </>
  );
}
