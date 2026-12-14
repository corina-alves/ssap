import type { Metadata } from 'next';
import { abrirPainel } from '../moldura';
import { PaginaDiagramas } from '../paginas';

export const metadata: Metadata = { title: 'Painel de Segurança Hídrica — Diagramas Hidrológicos' };

/** Diagramas Hidrológicos: submenu das bacias; ?bacia= abre direto numa delas. */
export default async function Diagramas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { usuario, busca, data, hoje } = await abrirPainel(searchParams);
  return <PaginaDiagramas usuario={usuario} data={data} hoje={hoje} busca={busca} />;
}
