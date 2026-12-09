import type { Metadata } from 'next';
import { abrirPainel } from './moldura';
import { PaginaGeral } from './paginas';

export const metadata: Metadata = { title: 'Painel de Segurança Hídrica — visão geral' };

/**
 * Painel interativo da área restrita (exige login e visualizar_dashboard na
 * Sala Alfredo Pisani). O mesmo painel é público no site, em
 * /painel-seguranca-hidrica (paginas.tsx); esta é a visão geral: cards dos
 * sistemas, mapa, volume útil e participação no SIM.
 */
export default async function PainelInterativo({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { usuario, data, hoje } = await abrirPainel(searchParams);
  return <PaginaGeral usuario={usuario} data={data} hoje={hoje} />;
}
