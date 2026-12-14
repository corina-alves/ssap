import type { Metadata } from 'next';
import { abrirPainelPublico, BASE_PUBLICO } from '@/app/acesso/painel_interativo/moldura';
import { PaginaDiagramas } from '@/app/acesso/painel_interativo/paginas';

export const metadata: Metadata = { title: 'Painel de Segurança Hídrica — Diagramas Hidrológicos' };

/** Diagramas Hidrológicos (público): submenu das bacias; ?bacia= abre direto numa delas. */
export default async function Diagramas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { busca, data, hoje } = await abrirPainelPublico(searchParams);
  return <PaginaDiagramas base={BASE_PUBLICO} data={data} hoje={hoje} busca={busca} />;
}
