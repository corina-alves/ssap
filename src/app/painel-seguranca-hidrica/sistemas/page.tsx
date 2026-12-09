import type { Metadata } from 'next';
import { abrirPainelPublico, BASE_PUBLICO } from '@/app/acesso/painel_interativo/moldura';
import { PaginaSistemas } from '@/app/acesso/painel_interativo/paginas';

export const metadata: Metadata = { title: 'Painel de Segurança Hídrica — análise por sistema' };

/** Análise por sistema (público, dados do SSD). ?sistema= e ?vista= abrem direto num sistema e numa sub-aba. */
export default async function Sistemas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { busca, data, hoje } = await abrirPainelPublico(searchParams);
  return <PaginaSistemas base={BASE_PUBLICO} data={data} hoje={hoje} busca={busca} />;
}
