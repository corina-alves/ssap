import type { Metadata } from 'next';
import { abrirPainelPublico, BASE_PUBLICO } from '@/app/acesso/painel_interativo/moldura';
import { PaginaGeral } from '@/app/acesso/painel_interativo/paginas';

export const metadata: Metadata = {
  title: 'Painel de Segurança Hídrica — visão geral',
  description: 'Situação hídrica e análise dos sistemas produtores da RMSP: volume útil, faixas do Protocolo de Escassez, chuva, vazões e a bacia do Paraíba do Sul.',
};

/** Visão geral (público): cards dos sistemas, mapa, volume útil e participação no SIM. */
export default async function PainelSegurancaHidrica({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { data, hoje } = await abrirPainelPublico(searchParams);
  return <PaginaGeral base={BASE_PUBLICO} data={data} hoje={hoje} />;
}
