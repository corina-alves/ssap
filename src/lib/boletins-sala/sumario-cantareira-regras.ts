import type { PeriodoCheia, PostoJusante, ReferenciaPae } from '@/conteudo/sumario-cantareira';
import { arred } from '../integracoes/http';
import { instante, type Cotas, type Medicao } from '../integracoes/sibh-medicoes';
import { dif, maisProxima, serieDoPosto, temCotas, tendencia, ultima, type Tendencia } from './boletim-ribeira-regras';
import { classificar, type Situacao } from './sumario-automatico-tp';

/**
 * Regras do Sumário Executivo do Sistema Cantareira, sem rede nem banco
 * (testadas em tests/sumario-cantareira.test.ts). Os dados coletados ficam
 * gravados no sumário em JSON: datas em texto ISO.
 *   chuva 24 h   soma das leituras do radar da bacia em (ref − 24 h, ref]
 *   nível atual  leitura mais recente até a referência, de no máximo 12 h antes
 *   variação 24h nível atual − leitura mais próxima de 24 h antes (± 30 min)
 *   variação 72h nível atual − leitura mais próxima de 72 h antes (± 30 min)
 *   tendência    sinal da variação arredondada a 2 casas (0,00 = estável)
 *   classificação pelas cotas de referência do SIBH (as mesmas do Chuva Agora)
 *   atrasado     leitura atual mais de 1 h antes da referência
 */

export type { Situacao, Tendencia };

const HORA = 3_600_000;
/** Leitura mais velha que isto (antes da referência) sai marcada como atrasada. */
export const ATRASO_MS = HORA;
/** Tolerância da leitura de 24 h antes. */
export const TOLERANCIA_24H = 30 * 60_000;

/** Coleta de uma seção: de onde veio, quando, e se deu certo. */
export type Coleta = {
  fonte: string;
  coletadoEm: string;
  ok: boolean;
  mensagem?: string;
};
export type ValorDia = { valor: number; data: string } | null;

export type AreaChuva = {
  chave: string;
  rotulo: string;
  radar: { id: number; prefixo: string };
  /** chuva 24 h: do ponto de radar da bacia ou média de vários pontos de radar (sumários antigos: sem o campo = radar) */
  origem?: 'radar' | 'radares';
  /** origem radares: o acumulado de cada ponto (null = sem leitura nas 24 h); a chuva 24 h é a média dos que têm */
  pontosRadar?: {
    id: number;
    prefixo: string;
    nome: string;
    mm: number | null;
  }[];
  chuva24h: number | null;
  /** última leitura de radar somada (ISO); null = nenhum ponto mandou nada nas 24 h */
  ultimaLeitura: string | null;
  previsao24h: number | null;
  previsao72h: number | null;
  pontosPrevisao: number;
};
export type Hidromet = Coleta & { areas: AreaChuva[] };

export type LinhaReservatorio = {
  nome: string;
  space: number;
  cota: ValorDia;
  volume: ValorDia;
  afluencia: ValorDia;
  defluencia: ValorDia;
  /** variação do volume útil no dia (p.p.): o dia do volume menos o dia anterior */
  variacao: ValorDia;
};
export type Reservatorios = Coleta & { linhas: LinhaReservatorio[] };

export type LinhaPosto = PostoJusante & {
  nivel: number | null;
  vazao: number | null;
  /** instante da leitura atual (ISO) */
  lidoEm: string | null;
  atrasado: boolean;
  variacao24h: number | null;
  tendencia: Tendencia | null;
  /** nível atual − leitura mais próxima de 72 h antes (± 30 min); sumários antigos: sem o campo */
  variacao72h?: number | null;
  tendencia72h?: Tendencia | null;
  /** null: posto sem cota de referência no SIBH (ou sem leitura) */
  situacao: Situacao | null;
  cotaRef: { rotulo: string; valor: number } | null;
  cotas: Cotas | null;
};
export type Postos = Coleta & { linhas: LinhaPosto[] };

/** Vazão descarregada de uma represa (SSD, média diária): a do último dia até a referência e a variação para o dia anterior. */
export type LinhaDescarga = {
  nome: string;
  space: number;
  atual: ValorDia;
  variacao: ValorDia;
};
export type Descargas = Coleta & { linhas: LinhaDescarga[] };

/**
 * Valores do diagrama unifilar do Sistema Cantareira no dia da referência (as
 * mesmas chaves do painel: "local:variável" do SSD, radar:<posto>,
 * sibh-nivel:<posto>, sibh-vazao:<posto>), gravados com o sumário.
 */
export type ValoresDiagrama = Coleta & {
  data: string;
  /** qual diagrama: o da Bacia do Piracicaba desde 15/12/2026; sem o campo, o do Sistema Cantareira (sumários antigos) */
  chave?: 'cantareira' | 'piracicaba';
  /** instante da situação (ISO): a referência ou o escolhido em "Ver situação em" (sumários antigos: sem o campo, o dia) */
  instante?: string;
  valores: Record<string, { valor: number; data: string; hora?: string } | null>;
};

/** Referências do PAE (configuração do sumário) no momento da coleta. */
/** periodo: das referências de cheia da Sala (sumários desde 22/12/2026); sem ele, as de antes (cota-alvo configurada). */
export type ReferenciasPae = Coleta & { linhas: ReferenciaPae[]; periodo?: PeriodoCheia };

/** O que foi coletado, por seção (cada uma atualizada à parte). */
export type DadosSumario = {
  hidromet?: Hidromet;
  reservatorios?: Reservatorios;
  postos?: Postos;
  descargas?: Descargas;
  diagrama?: ValoresDiagrama;
  pae?: ReferenciasPae;
};

// ---------------------------------------------------------------- chuva

/** Chuva somada de um posto em (ini, fim] e o instante da última leitura somada; null sem nenhuma leitura. */
export function somaChuva(med: Medicao[] | null, id: number, ini: number, fim: number): { mm: number; ultima: number } | null {
  const s = String(id);
  let mm = 0;
  let ult = -Infinity;
  for (const [i, d, v] of med ?? []) {
    if (i !== s || v === null) continue;
    const t = instante(d);
    if (!(t > ini && t <= fim)) continue;
    mm += v;
    if (t > ult) ult = t;
  }
  return Number.isFinite(ult) ? { mm: arred(Math.max(0, mm), 1), ultima: ult } : null;
}

/**
 * Chuva de uma área pela média de vários pontos de radar: o acumulado em
 * (ini, fim] de cada ponto e a média dos que têm leitura (ponto sem leitura
 * fica de fora, não conta como zero). mm null: nenhum ponto com leitura.
 */
export function mediaRadares(
  med: Medicao[] | null,
  pontos: readonly { id: number; prefixo: string; nome: string }[],
  ini: number,
  fim: number,
): {
  mm: number | null;
  ultima: number | null;
  pontos: { id: number; prefixo: string; nome: string; mm: number | null }[];
} {
  const lidos = pontos.map((p) => ({ p, c: somaChuva(med, p.id, ini, fim) }));
  const com = lidos.flatMap((l) => (l.c ? [l.c] : []));
  return {
    mm: com.length ? arred(com.reduce((s, c) => s + c.mm, 0) / com.length, 1) : null,
    ultima: com.length ? Math.max(...com.map((c) => c.ultima)) : null,
    pontos: lidos.map(({ p, c }) => ({
      id: p.id,
      prefixo: p.prefixo,
      nome: p.nome,
      mm: c ? c.mm : null,
    })),
  };
}

// ---------------------------------------------------------------- reservatórios

/** Último valor até a data (inclusive) numa série diária; null sem nenhum. */
export function ultimoAte(pontos: { data: string; valor: number }[], data: string): ValorDia {
  const p = pontos.filter((x) => x.data <= data).at(-1);
  return p ? { valor: p.valor, data: p.data } : null;
}

/** Variação de uma série diária (volume útil em p.p., vazão descarregada em m³/s): o último dia até a data menos o dia anterior a ele. */
export function variacaoVolume(pontos: { data: string; valor: number }[], data: string, diaAnterior: (d: string) => string): ValorDia {
  const ult = ultimoAte(pontos, data);
  if (!ult) return null;
  const antes = pontos.find((p) => p.data === diaAnterior(ult.data));
  return antes ? { valor: arred(ult.valor - antes.valor, 2) || 0, data: ult.data } : null;
}

// ---------------------------------------------------------------- postos

const ROTULO_COTA: Record<keyof Cotas, string> = {
  atencao: 'atenção',
  alerta: 'alerta',
  emergencia: 'emergência',
  extravasamento: 'extravasamento',
};
const ORDEM_COTAS: (keyof Cotas)[] = ['atencao', 'alerta', 'emergencia', 'extravasamento'];
const DA_SITUACAO: Partial<Record<Situacao, keyof Cotas>> = {
  ATENÇÃO: 'atencao',
  ALERTA: 'alerta',
  EMERGÊNCIA: 'emergencia',
  EXTRAVASAMENTO: 'extravasamento',
};

/**
 * Cota de referência que vale para o posto agora: a da situação em que ele está
 * (fora do normal) ou, no normal, a próxima acima do nível (a primeira que ele
 * atingiria). Sem nível, a primeira cota que o posto tem.
 */
export function cotaReferencia(nivel: number | null, cotas: Cotas | null, situacao: Situacao | null): { rotulo: string; valor: number } | null {
  if (!temCotas(cotas)) return null;
  const k = situacao ? DA_SITUACAO[situacao] : undefined;
  if (k && cotas[k] !== null) return { rotulo: ROTULO_COTA[k], valor: cotas[k]! };
  const proxima = ORDEM_COTAS.find((c) => cotas[c] !== null && (nivel === null || cotas[c]! > nivel)) ?? ORDEM_COTAS.find((c) => cotas[c] !== null)!;
  return { rotulo: ROTULO_COTA[proxima], valor: cotas[proxima]! };
}

/** Linha de um posto a jusante: leitura até a referência, variação em 24 h, tendência e classificação. */
export function linhaPosto(p: PostoJusante, med: Medicao[] | null, cotas: Cotas | null, ref: number): LinhaPosto {
  const serie = serieDoPosto(med, p.id);
  const atual = ultima(serie, ref);
  const antes = atual ? maisProxima(serie, atual.em - 24 * HORA, TOLERANCIA_24H) : null;
  const variacao = dif(atual?.nivel ?? null, antes?.nivel ?? null);
  const antes72 = atual ? maisProxima(serie, atual.em - 72 * HORA, TOLERANCIA_24H) : null;
  const variacao72 = dif(atual?.nivel ?? null, antes72?.nivel ?? null);
  const comCotas = temCotas(cotas) ? cotas : null;
  const situacao = atual && comCotas ? classificar(atual.nivel, comCotas) : null;
  return {
    ...p,
    nivel: atual ? arred(atual.nivel, 2) : null,
    vazao: atual?.vazao == null ? null : arred(atual.vazao, 2),
    lidoEm: atual ? new Date(atual.em).toISOString() : null,
    atrasado: !!atual && ref - atual.em > ATRASO_MS,
    variacao24h: variacao,
    tendencia: tendencia(variacao),
    variacao72h: variacao72,
    tendencia72h: tendencia(variacao72),
    situacao,
    cotaRef: cotaReferencia(atual?.nivel ?? null, comCotas, situacao),
    cotas: comCotas,
  };
}

// ---------------------------------------------------------------- datas (Brasília, UTC−3 o ano todo)

const FUSO_MS = 3 * HORA;
/** "2026-12-14T07:00" (Brasília) → instante; null se inválido. */
export function lerReferencia(texto: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(texto)) return null;
  const t = Date.parse(`${texto}:00-03:00`);
  return Number.isFinite(t) ? t : null;
}
/** Instante → "2026-12-14T07:00" (Brasília), para o campo de data e hora. */
export const paraCampo = (ms: number) => new Date(ms - FUSO_MS).toISOString().slice(0, 16);
/** Instante → "2026-12-14" (dia em Brasília). */
export const diaSp = (ms: number) => new Date(ms - FUSO_MS).toISOString().slice(0, 10);
/** Instante → "14/12/2026 07:00" (Brasília). */
export const dataHoraBr = (ms: number) => {
  const c = paraCampo(ms);
  return `${c.slice(8, 10)}/${c.slice(5, 7)}/${c.slice(0, 4)} ${c.slice(11, 16)}`;
};
