import { BASE_PUBLICO, paraVisaoGeral } from '@/app/acesso/painel_interativo/moldura';

/** A aba "Chuva e vazão" saiu do painel (os gráficos estão na Visão geral): o endereço antigo leva para lá. */
export default async function ChuvaVazao({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return paraVisaoGeral(searchParams, BASE_PUBLICO);
}
