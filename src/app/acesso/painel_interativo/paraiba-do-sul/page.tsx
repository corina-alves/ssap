import type { Metadata } from 'next';
import { abrirPainelParaiba } from '../moldura';
import { PaginaParaiba } from '../paginas';

export const metadata: Metadata = { title: 'Painel de Segurança Hídrica — Paraíba do Sul' };

/**
 * Bacia do Paraíba do Sul. Quem vê só esta página (Sala Vale do Paraíba) não
 * vê os cartões dos sistemas produtores da RMSP nem as outras abas do painel.
 */
export default async function ParaibaDoSul({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { usuario, data, hoje, acesso } = await abrirPainelParaiba(searchParams);
  return <PaginaParaiba usuario={usuario} data={data} hoje={hoje} acesso={acesso} />;
}
