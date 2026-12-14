import { BASE_PUBLICO, paraVisaoGeral } from '@/app/acesso/painel_interativo/moldura';

/** A aba "Acompanhamento" saiu do painel (a tabela está na Visão geral): o endereço antigo leva para lá. */
export default async function Acompanhamento({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return paraVisaoGeral(searchParams, BASE_PUBLICO);
}
