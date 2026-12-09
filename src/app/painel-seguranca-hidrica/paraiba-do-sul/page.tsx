import type { Metadata } from 'next';
import { abrirPainelPublico, BASE_PUBLICO } from '@/app/acesso/painel_interativo/moldura';
import { PaginaParaiba } from '@/app/acesso/painel_interativo/paginas';

export const metadata: Metadata = { title: 'Painel de Segurança Hídrica — Paraíba do Sul' };

/** Bacia do Paraíba do Sul (público): diagrama unifilar, volumes e transposição. */
export default async function ParaibaDoSul({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { data, hoje } = await abrirPainelPublico(searchParams);
  return <PaginaParaiba base={BASE_PUBLICO} data={data} hoje={hoje} />;
}
