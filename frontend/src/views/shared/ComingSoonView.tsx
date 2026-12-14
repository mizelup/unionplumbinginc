import { PageHeader } from '../../components/ui/PageHeader';

export default function ComingSoonView({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} crumbs={[{ label: title }]} />
      <section className="panel">
        <h3>Módulo en construcción</h3>
        <p>Lo implementaremos en una de las próximas fases.</p>
      </section>
    </>
  );
}