import type { Metadata } from 'next';
import { abrirPainelPublico, BASE_PUBLICO } from '@/app/acesso/painel_interativo/moldura';
import { PaginaChuvaVazao } from '@/app/acesso/painel_interativo/paginas';

export const metadata: Metadata = { title: 'Painel de Segurança Hídrica — chuva e vazão' };

/** Chuva e vazão natural do dia no SIM e por sistema produtor (público). */
export default async function ChuvaVazao({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { data, hoje } = await abrirPainelPublico(searchParams);
  return <PaginaChuvaVazao base={BASE_PUBLICO} data={data} hoje={hoje} />;
}
