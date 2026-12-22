import { aplica, DIAS_VARIACAO, ESTRUTURAS, TRANSPOSICAO_MINIMA, type Estrutura, type TipoEstrutura } from '@/conteudo/sumario-paraiba';
import { somarDias } from '../integracoes/comum';
import { arred } from '../integracoes/http';
import { ultimoDia, type DiaOns } from '../integracoes/ons';
import type { Cotas, Medicao } from '../integracoes/sibh-medicoes';
import { dif, maisProxima, serieDoPosto, temCotas, tendencia, ultima, type Tendencia } from './boletim-ribeira-regras';
import { cotaReferencia, type Coleta } from './sumario-cantareira-regras';
import { situacaoResolucao } from './paraiba';
import { classificar, type Situacao } from './sumario-automatico-tp';

/**
 * Regras do Sumário Executivo do Rio Paraíba do Sul, sem rede nem banco
 * (testadas em tests/sumario-paraiba.test.ts). Os dados coletados ficam
 * gravados no sumário em JSON: datas em texto ISO.
 *   chuva        média dos pluviômetros da UGRHI 02 com leitura válida (≥ 0) no
 *                período até a referência; posto sem leitura fica de fora (não
 *                conta como zero) e, sem nenhum, a média é "sem dado", nunca 0
 *   estruturas   último dia do ONS até a data da referência (até 7 dias antes:
 *                o ONS publica até ontem); variação: volume do dia − o de 7 dias antes
 *   pontos       leitura mais recente até a referência (de até 12 h antes),
 *                classificada pelas cotas de referência do SIBH (as do Chuva
 *                Agora); só entram os que estão em atenção ou acima
 *   tendência    nível atual − leitura de 1 h antes (± 20 min), a 2 casas
 */

export type { Coleta, Situacao, Tendencia };

const HORA = 3_600_000;
/** Leitura de 1 h antes da atual, para a tendência: tolerância. */
export const TOLERANCIA_1H = 20 * 60_000;
/** Leitura mais velha que isto (antes da referência) sai marcada como atrasada. */
export const ATRASO_MS = HORA;

// ---------------------------------------------------------------- condições hidrológicas

/** Pluviômetro com o acumulado no período (o PontoChuvaEstado de situacao-rios). */
export type PostoChuva = { id: string; p: string; n: string; c: string; u: number; v: number };

export type ChuvaPeriodo = {
  horas: number;
  /** média dos postos com leitura válida; null: nenhum posto com leitura (sem dado) */
  media: number | null;
  /** postos com leitura válida no período */
  postos: number;
  /** dos postos com leitura, os que somaram 0,0 mm */
  zeros: number;
  /** pluviômetros transmitindo no cadastro do SIBH sem leitura no período (null: cadastro indisponível) */
  semLeitura: number | null;
  maior: { prefixo: string; nome: string; cidade: string; mm: number } | null;
};

export type PrevisaoPeriodo = { horas: number; media: number | null; pontos: number };

export type Hidromet = Coleta & { chuva: ChuvaPeriodo[]; previsao: PrevisaoPeriodo[] };

/**
 * Chuva de um período na UGRHI: `postos` é a lista do estado inteiro (null =
 * SIBH sem resposta); `transmitindo`, os ids dos pluviômetros da UGRHI que
 * transmitem (null = cadastro indisponível).
 */
export function chuvaPeriodo(horas: number, postos: PostoChuva[] | null, ugrhi: number, transmitindo: string[] | null): ChuvaPeriodo {
  const validos = (postos ?? []).filter((p) => p.u === ugrhi && Number.isFinite(p.v) && p.v >= 0);
  const ids = new Set(validos.map((p) => p.id));
  const maior = validos.reduce<PostoChuva | null>((m, p) => (!m || p.v > m.v ? p : m), null);
  return {
    horas,
    media: validos.length ? arred(validos.reduce((s, p) => s + p.v, 0) / validos.length, 1) : null,
    postos: validos.length,
    zeros: validos.filter((p) => p.v === 0).length,
    semLeitura: transmitindo === null || postos === null ? null : transmitindo.filter((id) => !ids.has(id)).length,
    maior: maior && maior.v > 0 ? { prefixo: maior.p, nome: maior.n, cidade: maior.c, mm: arred(maior.v, 1) } : null,
  };
}

// ---------------------------------------------------------------- reservatórios e usinas (ONS)

export type LinhaEstrutura = Estrutura & {
  /** dia do dado (AAAA-MM-DD); null: o ONS não tem nada nos 7 dias até a data */
  dia: string | null;
  cota: number | null;
  volume: number | null;
  /** volume útil do dia − o de 7 dias antes (p.p.) */
  variacao7d: number | null;
  afluencia: number | null;
  defluencia: number | null;
  /** vazão bombeada/transferida para fora da calha (Santa Cecília → Guandu, Tocos → Lajes…) */
  transferida: number | null;
};
export type Estruturas = Coleta & {
  data: string;
  linhas: LinhaEstrutura[];
  /** referências operacionais da Resolução Conjunta nº 1.382/2015 com os mesmos valores do ONS da tabela */
  referencias: Referencias;
};

/** Linha de uma estrutura com os dias do ONS dela; só preenche as colunas que se aplicam ao tipo. */
export function linhaEstrutura(e: Estrutura, dias: Record<string, DiaOns> | undefined, data: string): LinhaEstrutura {
  const dia = ultimoDia(dias, data);
  const v = dia ? dias![dia]! : null;
  const se = (tipo: TipoEstrutura, coluna: Parameters<typeof aplica>[1], x: number | null | undefined) => (aplica(tipo, coluna) && x != null ? x : null);
  const antes = dia ? (dias?.[somarDias(dia, -DIAS_VARIACAO)]?.volumePct ?? null) : null;
  return {
    ...e,
    dia,
    cota: se(e.tipo, 'cota', v?.nivel),
    volume: se(e.tipo, 'volume', v?.volumePct),
    variacao7d: se(e.tipo, 'variacao7d', v?.volumePct != null && antes !== null ? arred(v.volumePct - antes, 2) || 0 : null),
    afluencia: se(e.tipo, 'afluencia', v?.afluente),
    defluencia: se(e.tipo, 'defluencia', v?.defluente),
    transferida: v?.transferida ?? null,
  };
}

// ---------------------------------------------------------------- referências operacionais (Resolução Conjunta nº 1.382/2015)

/** Estruturas da resolução pelo código do ONS (as chaves de RESOLUCAO_1382, do Boletim Diário Vale do Paraíba, são as do SAR). */
const ONS_DA_RESOLUCAO: Record<string, string> = {
  PBPARA: 'PARAIBUNA',
  PBSTAB: 'SANTA BRANCA',
  PBJAGU: 'JAGUARI',
  PBFUNI: 'FUNIL',
  PBSTAC: 'SANTA CECILIA',
  RLPPAS: 'PEREIRA PASSOS',
};

export type LinhaReferencia = {
  nome: string;
  /** vazão mínima da resolução (m³/s), instantânea ou média diária (o bombeamento para o Guandu) */
  minima: number;
  tipoMinima: string;
  /** defluência média do dia no ONS; no Guandu, a vazão bombeada em Santa Cecília; null: sem dado */
  defluencia: number | null;
  /** mínimo de volume útil do 1º estágio (%); null: a resolução não fixa para a estrutura */
  vuMinimo1: number | null;
  /** volume útil do dia (%); null com temVolume: sem dado; sem temVolume: não se aplica */
  volume: number | null;
  temVolume: boolean;
  /** quantos mínimos de estágio o volume já rompeu (0 = no mínimo do 1º ou acima); null: sem volume ou sem estágios */
  faixa: number | null;
};

export type Referencias = {
  linhas: LinhaReferencia[];
  /** Art. 2º: cota de Paraibuna (média do dia no ONS), o nível mínimo operacional normal e a folga (cota − mínimo) */
  paraibuna: { cota: number | null; minimo: number; folga: number | null };
};

/**
 * A tabela de referências operacionais: vazões mínimas (Art. 1º, I), mínimo de
 * volume útil do 1º estágio (Art. 1º, V) e o nível mínimo de Paraibuna (Art. 2º)
 * ao lado dos valores do ONS da tabela de estruturas (situacaoResolucao, a mesma
 * do Boletim Diário). Na ordem do modelo da Sala: o bombeamento para o Guandu por último.
 */
export function referenciasOperacionais(linhas: LinhaEstrutura[]): Referencias {
  const pela = new Map<string, LinhaEstrutura>();
  for (const l of linhas) {
    const chave = ONS_DA_RESOLUCAO[l.ons];
    if (chave) pela.set(chave, l);
  }
  const r = situacaoResolucao(Object.fromEntries([...pela].map(([k, l]) => [k, { defluencia: l.defluencia, cota: l.cota, volume: l.volume }])));
  const estagio = new Map<string, (typeof r.estagios)[number]>(r.estagios.map((e) => [e.chave, e]));
  const saida: LinhaReferencia[] = [];
  let guandu: LinhaReferencia | null = null;
  for (const v of r.vazoes) {
    if (!v.chave) {
      guandu = { nome: 'Bombeamento Guandu', minima: v.minima, tipoMinima: v.tipo, defluencia: pela.get('SANTA CECILIA')?.transferida ?? null, vuMinimo1: null, volume: null, temVolume: false, faixa: null };
      continue;
    }
    const l = pela.get(v.chave);
    const e = estagio.get(v.chave);
    // pelo cadastro (e não pelo dado): sem dado do ONS, o volume sai como sem dado, e não como "não se aplica"
    const tipo = ESTRUTURAS.find((x) => ONS_DA_RESOLUCAO[x.ons] === v.chave)?.tipo;
    const temVolume = !!tipo && aplica(tipo, 'volume');
    saida.push({
      nome: v.nome,
      minima: v.minima,
      tipoMinima: v.tipo,
      defluencia: v.defluencia,
      vuMinimo1: e ? e.limites[0] : null,
      volume: temVolume ? (l?.volume ?? null) : null,
      temVolume,
      faixa: e ? e.faixa : null,
    });
  }
  return { linhas: guandu ? [...saida, guandu] : saida, paraibuna: { ...r.paraibuna } };
}

// ---------------------------------------------------------------- pontos acima das cotas de referência

/**
 * Corpo hídrico de um posto pelo nome no SIBH (o cadastro não tem o rio): o
 * "Rio …", "Ribeirão …" ou "Córrego …" do nome, até a primeira separação ou
 * palavra de lugar; nos postos das barragens, o rio da barragem. Sem nada
 * disso: "" (a célula sai "—" e o operador completa).
 */
const BARRAGENS: [RegExp, string][] = [
  // "UHE Barramento" e "UHE Jusante" só em Paraibuna (abaixo): a UHE Paraibuna, no Rio Paraibuna
  [/^UHE (Barramento|Jusante)$/, 'Rio Paraibuna'],
  [/^UHE Santa Branca (Barramento|Jusante)$/, 'Rio Paraíba do Sul'],
  [/^UHE Jaguari (Barramento|Jusante)$/, 'Rio Jaguari'],
  [/^UHE Funil Montante\b/, 'Rio Paraíba do Sul'],
  // PCH Queluz e PCH Lavrinhas, as duas no Paraíba do Sul
  [/^PCH (Barramento|Jusante)$/, 'Rio Paraíba do Sul'],
];
const PARADAS = /^(Est\.?|Estrada|Foz|Jusante|Montante|Barragem|Barramento|Ponte|Passarela|Captação|Várzea|Jardim|Piquete|Fazenda|em|E\d-\d+|\d.*)$/i;

export function corpoHidrico(nome: string, cidade = ''): string {
  // o local entre parênteses ("Jacareí (Rio Paraíba do Sul)"); sem parênteses, o nome todo
  const local = (nome.match(/\(([^()]*)\)\s*$/)?.[1] ?? nome).trim();
  const m = local.match(/\b(Rio|Ribeirão|Córrego)\s+([^-–(),]+)/);
  if (m) {
    const palavras: string[] = [];
    for (const w of m[2]!.trim().split(/\s+/)) {
      if (PARADAS.test(w)) break;
      palavras.push(w);
    }
    while (palavras.length && /^(de|do|da|dos|das)$/i.test(palavras.at(-1)!)) palavras.pop();
    if (palavras.length) {
      const rio = `${m[1]} ${palavras.join(' ')}`;
      // "Rio Paraíba" na UGRHI 02 é o Paraíba do Sul (Captação Rio Paraíba, em São José dos Campos)
      return rio === 'Rio Paraíba' ? 'Rio Paraíba do Sul' : rio;
    }
  }
  // posto de barragem (os nomes "UHE Barramento"/"UHE Jusante" não dizem a usina: vale o município)
  for (const [re, rio] of BARRAGENS) {
    if (!re.test(local)) continue;
    if (/^UHE (Barramento|Jusante)$/.test(local) && cidade !== 'Paraibuna') continue;
    return rio;
  }
  return '';
}

/** Posto fluviométrico candidato (cadastro do SIBH) com o corpo hídrico. */
export type PostoParaiba = { id: number; prefixo: string; nome: string; cidade: string; corpo: string };

export type LinhaPonto = PostoParaiba & {
  nivel: number | null;
  /** instante da leitura atual (ISO) */
  lidoEm: string | null;
  atrasado: boolean;
  /** null: sem leitura ou sem cota */
  situacao: Situacao | null;
  cotaRef: { rotulo: string; valor: number } | null;
  /** nível atual − cota de referência (m) */
  diferenca: number | null;
  /** nível atual − leitura de 1 h antes (m) */
  variacao1h: number | null;
  tendencia: Tendencia | null;
};

/** Linha de um posto: leitura até a referência, classificação pelas cotas, diferença para a cota e tendência em 1 h. */
export function linhaPonto(p: PostoParaiba, med: Medicao[] | null, cotas: Cotas | null, ref: number): LinhaPonto {
  const serie = serieDoPosto(med, p.id);
  const atual = ultima(serie, ref);
  const antes = atual ? maisProxima(serie, atual.em - HORA, TOLERANCIA_1H) : null;
  const variacao = dif(atual?.nivel ?? null, antes?.nivel ?? null);
  const comCotas = temCotas(cotas) ? cotas : null;
  const situacao = atual && comCotas ? classificar(atual.nivel, comCotas) : null;
  const cotaRef = cotaReferencia(atual?.nivel ?? null, comCotas, situacao);
  return {
    ...p,
    nivel: atual ? arred(atual.nivel, 2) : null,
    lidoEm: atual ? new Date(atual.em).toISOString() : null,
    atrasado: !!atual && ref - atual.em > ATRASO_MS,
    situacao,
    cotaRef,
    diferenca: atual && cotaRef ? dif(atual.nivel, cotaRef.valor) : null,
    variacao1h: variacao,
    tendencia: tendencia(variacao),
  };
}

/**
 * Ordem da tabela: extravasamento, emergência, alerta, atenção e normal; os sem
 * classificação (sem cota ou sem leitura) por último; no mesmo estado, a maior
 * diferença primeiro (no normal, o mais perto da próxima cota).
 */
const ORDEM: Situacao[] = ['EXTRAVASAMENTO', 'EMERGÊNCIA', 'ALERTA', 'ATENÇÃO', 'NORMAL'];
const posicao = (s: Situacao | null) => (s && ORDEM.includes(s) ? ORDEM.indexOf(s) : ORDEM.length);
export const acimaDaCota = (l: LinhaPonto) => l.situacao !== null && l.situacao !== 'NORMAL';
export const ordenarPontos = (ls: LinhaPonto[]) =>
  [...ls].sort((a, b) => posicao(a.situacao) - posicao(b.situacao) || (b.diferenca ?? 0) - (a.diferenca ?? 0) || a.prefixo.localeCompare(b.prefixo));

export type Pontos = Coleta & {
  /** só os postos em atenção ou acima, na ordem da tabela (os do diagnóstico) */
  linhas: LinhaPonto[];
  /** os da tabela: todos os postos do diagrama simplificado, em qualquer situação, e os demais acima das cotas */
  tabela: LinhaPonto[];
  /** postos telemétricos da UGRHI com alguma cota de referência no SIBH */
  comCota: number;
  /** desses, os com leitura até a referência (de até 12 h antes) */
  comLeitura: number;
  /** desses, os em situação normal (abaixo da cota de atenção): os cartões da seção 3 */
  normais: number;
  /** prefixos dos postos com cota sem leitura nas 12 h antes da referência */
  semLeitura: string[];
};

// ---------------------------------------------------------------- diagrama unifilar simplificado

/**
 * Valores do diagrama simplificado (conteudo/diagrama-paraiba-sumario.ts) no
 * instante da referência, nas chaves do painel: ONS (<local>:<variável>, médias
 * do último dia publicado), a transposição (44:3, chave do SSD; ver
 * FonteTransposicao) e postos do SIBH (sibh-nivel/vazao/situacao/cota-*:<id>).
 */
export type DiagramaParaiba = Coleta & {
  data: string;
  /** instante da situação (ISO) */
  instante: string;
  valores: Record<string, { valor: number; data: string; hora?: string } | null>;
  /** de onde veio a transposição (44:3); ausente nas coletas de antes de 21/12/2026, que eram só do SSD */
  fonteTransposicao?: FonteTransposicao;
  /** só com a transposição sem operação: a última operação (ver UltimaTransposicao); null: procurada, sem resposta das fontes; ausente: não procurada */
  ultimaTransposicao?: UltimaTransposicao | null;
};

/**
 * A última operação da transposição, com ela sem operação (abaixo de
 * TRANSPOSICAO_MINIMA) na data: na série diária da mesma fonte (Sabesp; na
 * falta, SSD), o último dia com operação (`ultima`) e o primeiro sem operação
 * depois dele (`desde`). Sem `ultima`: nenhum dia com operação na série, que
 * começa em `desde` (pedido da Sala, 21/12/2026).
 */
export type UltimaTransposicao = { fonte: 'Sabesp' | 'SSD'; desde: string; ultima: { data: string; valor: number } | null };

/**
 * UltimaTransposicao na série diária até `data` (o dia do valor atual, sem
 * operação). Sem consulta: serve para testes. null: série vazia.
 */
export function ultimaOperacao(pontos: { data: string; valor: number }[], data: string, fonte: 'Sabesp' | 'SSD'): UltimaTransposicao | null {
  const ps = pontos.filter((p) => p.data <= data).sort((a, b) => a.data.localeCompare(b.data));
  if (!ps.length) return null;
  let i = ps.length - 1;
  while (i >= 0 && ps[i]!.valor < TRANSPOSICAO_MINIMA) i--;
  if (i < 0) return { fonte, desde: ps[0]!.data, ultima: null };
  // o primeiro dia sem operação depois dela; se a série acaba operando (publicada antes do valor atual), o dia do valor atual
  return { fonte, desde: ps[i + 1]?.data ?? data, ultima: { data: ps[i]!.data, valor: ps[i]!.valor } };
}

/**
 * Fonte da transposição Jaguari → Atibainha: a API da Sabesp (EEAB Jaguari; o
 * dia D é a média das 24 h até as 07h de D) e, só se ela estiver fora ou sem o
 * valor, o SSD. Um ou outro, nunca os dois (pedido da Sala, 21/12/2026).
 * null: nenhum dos dois tinha o valor.
 */
export type FonteTransposicao = 'Sabesp' | 'SSD' | null;

/** O que foi coletado, por seção (cada uma atualizada à parte). */
export type DadosSumario = {
  hidromet?: Hidromet;
  estruturas?: Estruturas;
  pontos?: Pontos;
  diagrama?: DiagramaParaiba;
};
