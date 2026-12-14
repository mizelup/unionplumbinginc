import { useCallback, useState } from 'react';
import { PageHeader } from '../../components/ui/PageHeader';
import { employeesApi } from '../../api/employeesApi';
import { groupsApi } from '../../api/groupsApi';
import { useResource } from '../../hooks/useResource';
import { EmployeesTab } from './EmployeesTab';
import { GroupsTab } from './GroupsTab';

type Tab = 'employees' | 'groups';

export default function EmployeesView() {
  const [tab, setTab] = useState<Tab>('employees');
  const employees = useResource(employeesApi.list);
  const groups = useResource(groupsApi.list);

  const reloadEmployees = employees.reload;
  const reloadGroups = groups.reload;
  const reload = useCallback(() => {
    void reloadEmployees();
    void reloadGroups();
  }, [reloadEmployees, reloadGroups]);

  const error = employees.error || groups.error;
  const ready = employees.data !== null && groups.data !== null;

  return (
    <>
      <PageHeader
        title="Empleados"
        subtitle="Administra tu personal, sus camiones y grupos de trabajo"
        crumbs={[{ label: 'Empleados' }]}
      />

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'employees'} className={`tabs__item ${tab === 'employees' ? 'active' : ''}`} onClick={() => setTab('employees')}>
          Empleados{employees.data ? ` (${employees.data.length})` : ''}
        </button>
        <button role="tab" aria-selected={tab === 'groups'} className={`tabs__item ${tab === 'groups' ? 'active' : ''}`} onClick={() => setTab('groups')}>
          Grupos{groups.data ? ` (${groups.data.length})` : ''}
        </button>
      </div>

      {!ready && error && <div className="alert alert--error" style={{ marginTop: '1.25rem' }}>{error}</div>}
      {!ready && !error && <p className="center">Cargando...</p>}

      {ready && tab === 'employees' && (
        <EmployeesTab employees={employees.data!} groups={groups.data!} onChanged={reload} />
      )}
      {ready && tab === 'groups' && (
        <GroupsTab groups={groups.data!} employees={employees.data!} onChanged={reload} />
      )}
    </>
  );
}