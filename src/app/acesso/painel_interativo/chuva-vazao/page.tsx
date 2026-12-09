import type { Metadata } from 'next';
import { abrirPainel } from '../moldura';
import { PaginaChuvaVazao } from '../paginas';

export const metadata: Metadata = { title: 'Painel de Segurança Hídrica — chuva e vazão' };

/** Chuva e vazão natural do dia no SIM e por sistema produtor. */
export default async function ChuvaVazao({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { usuario, data, hoje } = await abrirPainel(searchParams);
  return <PaginaChuvaVazao usuario={usuario} data={data} hoje={hoje} />;
}
