import { BASE_ACESSO, paraVisaoGeral } from '../moldura';

/** A aba "Chuva e vazão" saiu do painel (os gráficos estão na Visão geral): o endereço antigo leva para lá. */
export default async function ChuvaVazao({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return paraVisaoGeral(searchParams, BASE_ACESSO);
}
