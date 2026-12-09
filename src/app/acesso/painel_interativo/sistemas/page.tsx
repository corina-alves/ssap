import type { Metadata } from 'next';
import { abrirPainel } from '../moldura';
import { PaginaSistemas } from '../paginas';

export const metadata: Metadata = { title: 'Painel de Segurança Hídrica — análise por sistema' };

/** Análise por sistema (dados do SSD). ?sistema= e ?vista= abrem direto num sistema e numa sub-aba. */
export default async function Sistemas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { usuario, busca, data, hoje } = await abrirPainel(searchParams);
  return <PaginaSistemas usuario={usuario} data={data} hoje={hoje} busca={busca} />;
}
