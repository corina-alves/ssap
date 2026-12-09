import type { Metadata } from 'next';
import { abrirPainelPublico, BASE_PUBLICO } from '@/app/acesso/painel_interativo/moldura';
import { PaginaAcompanhamento } from '@/app/acesso/painel_interativo/paginas';

export const metadata: Metadata = { title: 'Painel de Segurança Hídrica — acompanhamento' };

/** Tabela de acompanhamento (público): volume, estágio, chuva e vazão de cada sistema. */
export default async function Acompanhamento({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { data, hoje } = await abrirPainelPublico(searchParams);
  return <PaginaAcompanhamento base={BASE_PUBLICO} data={data} hoje={hoje} />;
}
