import { BASE_ACESSO, paraVisaoGeral } from '../moldura';

/** A aba "Acompanhamento" saiu do painel (a tabela está na Visão geral): o endereço antigo leva para lá. */
export default async function Acompanhamento({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return paraVisaoGeral(searchParams, BASE_ACESSO);
}
