import type { Metadata } from 'next';
import { abrirPainel } from '../moldura';
import { PaginaAcompanhamento } from '../paginas';

export const metadata: Metadata = { title: 'Painel de Segurança Hídrica — acompanhamento' };

/** Tabela de acompanhamento: volume, estágio, chuva e vazão de cada sistema. */
export default async function Acompanhamento({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { usuario, data, hoje } = await abrirPainel(searchParams);
  return <PaginaAcompanhamento usuario={usuario} data={data} hoje={hoje} />;
}
