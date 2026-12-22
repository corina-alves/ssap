import { instante, type Medicao } from '../integracoes/sibh-medicoes';

/**
 * Vertimento da Barragem Taiaçupeba pelo vertedor de superfície (soleira livre),
 * pela metodologia da planilha public/acesso/plan/Vazoes_Vertimento_SPAT_OAR.xlsx,
 * aba "Cálculo de vazões", célula B11 (Taiaçupeba):
 *
 *     Qvert = SE(NA <= 747,21; 0; 2,2 × 7,7 × (NA − 747,21)^(3/2))      [m³/s]
 *
 * NA: cota da represa (m) no posto 1000019 do SIBH (Mogi das Cruzes — Barragem
 * Taiaçupeba, da SP Águas; station_prefix_id 33211), que manda o nível em cm.
 * O posto 1000934 (o mesmo local, da Sabesp; station_prefix_id 157) traz as
 * mesmas leituras (conferido de 16 a 18/12/2026), mas o cálculo usa só o 1000019,
 * como pedido pela Sala em 18/12/2026. 747,21 m é também o nível máximo normal de
 * Taiaçupeba nos limites operacionais da Sabesp (boletim operacional).
 */

/** Vertedor de superfície (soleira livre): Qvert = SE(NA <= soleira; 0; coeficiente × largura × (NA − soleira)^(3/2)). */
export type Vertedor = { readonly soleira: number; readonly coeficiente: number; readonly largura: number };

export const VERTEDOR_TAIACUPEBA: Vertedor = { soleira: 747.21, coeficiente: 2.2, largura: 7.7 };

/** station_prefix_id do posto 1000019 (Barragem Taiaçupeba, SP Águas) no SIBH. */
export const POSTO_TAIACUPEBA = 33211;

/**
 * Paraitinga, na mesma planilha (aba "Cálculo de vazões", célula N11, enviada pela Sala em 20/12/2026):
 *     Qvert = SE(NA <= 768,73; 0; 2,2 × 13,3 × (NA − 768,73)^(3/2))      [m³/s]
 * NA: cota no posto 1000281 do SIBH (Biritiba-Mirim — Barragem Paraitinga, da SP Águas; station_prefix_id
 * 33190), em cm. O posto 1000926 (o mesmo local, da Sabesp; id 163) traz as mesmas leituras (conferido
 * de 18 a 20/12/2026); como em Taiaçupeba, vale o da SP Águas.
 */
export const VERTEDOR_PARAITINGA: Vertedor = { soleira: 768.73, coeficiente: 2.2, largura: 13.3 };

/** station_prefix_id do posto 1000281 (Barragem Paraitinga, SP Águas) no SIBH. */
export const POSTO_PARAITINGA = 33190;

/** Vazão vertida (m³/s) pela cota (m): a fórmula da planilha. */
export function vazaoVertida(cota: number, vertedor: Vertedor): number {
  const { soleira, coeficiente, largura } = vertedor;
  return cota <= soleira ? 0 : coeficiente * largura * (cota - soleira) ** 1.5;
}

/** Vazão vertida de Taiaçupeba (m³/s) pela cota (m). */
export function vazaoVertidaTaiacupeba(cota: number): number {
  return vazaoVertida(cota, VERTEDOR_TAIACUPEBA);
}

/** Leitura da cota: instante (ms) e cota (m). */
export type LeituraCota = { t: number; cota: number };
/** Leitura com a vazão vertida calculada. */
export type PontoVertimento = LeituraCota & { vazao: number };

const HORA = 3_600_000;

export type SituacaoVertimento =
  /** Sem leitura até a referência (dentro da tolerância): não afirma nada. */
  | { estado: 'sem-dado' }
  /**
   * Cota acima da soleira na referência. `desde`: 'inicio', a leitura anterior ao
   * início estava na soleira ou abaixo (início constatado); 'lacuna', antes do
   * início há uma falha de leituras (verte desde pelo menos `inicio`); 'janela',
   * já vertia na primeira leitura consultada (começou antes dela).
   */
  | { estado: 'vertendo'; atual: PontoVertimento; inicio: PontoVertimento; desde: 'inicio' | 'lacuna' | 'janela' }
  /** Cota na soleira ou abaixo. `fim`: a leitura que encerrou o último vertimento, se foi nas últimas 24 h e sem falha de leituras. */
  | { estado: 'sem-vertimento'; atual: PontoVertimento; fim: PontoVertimento | null };

export type OpcoesVertimento = {
  /** Leitura mais velha que isto (antes da referência) não vale como a "atual". Padrão: 1 h, como nos pontos do sumário. */
  toleranciaMs?: number;
  /** Intervalo entre leituras acima do qual há falha de transmissão (o início ou o fim não se confirma). Padrão: 1 h. */
  lacunaMs?: number;
  /** Encerramento mais antigo que isto (antes da referência) não é mencionado. Padrão: 24 h. */
  fimRecenteMs?: number;
  /** O vertedor da represa. Padrão: o de Taiaçupeba. */
  vertedor?: Vertedor;
};

/**
 * Medições do SIBH do posto → leituras de cota em ordem de tempo. O nível vem em cm com uma casa
 * (76887,9); a cota fica em m com 2 casas, ARREDONDADA na segunda casa (76887,9 cm → 768,88 m;
 * 76887,4 cm → 768,87 m; meio centímetro sobe). Pedido da Sala em 22/12/2026, no lugar do corte de
 * 20/12: vale para a coluna "Cota atual" e para o vertimento (a vazão é calculada na cota arredondada).
 */
export function leiturasCota(med: Medicao[] | null, id = POSTO_TAIACUPEBA): LeituraCota[] {
  const porInstante = new Map<number, number>();
  for (const [posto, d, v] of med ?? []) {
    if (posto !== String(id) || v === null) continue;
    const t = instante(d);
    // + 1e-6: o SIBH manda 76887.49999999999 para 76887,5 (meio centímetro, que sobe)
    if (Number.isFinite(t)) porInstante.set(t, Math.round(v + 1e-6) / 100);
  }
  return [...porInstante].map(([t, cota]) => ({ t, cota })).sort((a, b) => a.t - b.t);
}

/**
 * Situação do vertimento na referência pelo histórico de cotas: a condição da
 * planilha (cota acima da soleira) leitura a leitura, sem tolerância nem média.
 * O início é a primeira leitura do trecho contínuo acima da soleira que chega à
 * referência; o encerramento, a primeira leitura na soleira ou abaixo depois do
 * último trecho acima dela.
 */
export function situacaoVertimento(leituras: LeituraCota[], ref: number, opcoes: OpcoesVertimento = {}): SituacaoVertimento {
  const { toleranciaMs = HORA, lacunaMs = HORA, fimRecenteMs = 24 * HORA, vertedor = VERTEDOR_TAIACUPEBA } = opcoes;
  const { soleira } = vertedor;
  const ponto = (l: LeituraCota): PontoVertimento => ({ ...l, vazao: vazaoVertida(l.cota, vertedor) });
  const ls = leituras.filter((l) => l.t <= ref && Number.isFinite(l.cota)).sort((a, b) => a.t - b.t);
  const atual = ls.at(-1);
  if (!atual || ref - atual.t > toleranciaMs) return { estado: 'sem-dado' };
  const acima = (l: LeituraCota) => l.cota > soleira;

  if (acima(atual)) {
    for (let i = ls.length - 1; ; i--) {
      if (i === 0) return { estado: 'vertendo', atual: ponto(atual), inicio: ponto(ls[0]!), desde: 'janela' };
      const l = ls[i]!;
      const antes = ls[i - 1]!;
      if (l.t - antes.t > lacunaMs) return { estado: 'vertendo', atual: ponto(atual), inicio: ponto(l), desde: 'lacuna' };
      if (!acima(antes)) return { estado: 'vertendo', atual: ponto(atual), inicio: ponto(l), desde: 'inicio' };
    }
  }

  let j = -1;
  for (let i = ls.length - 1; i >= 0; i--) {
    if (acima(ls[i]!)) {
      j = i;
      break;
    }
  }
  const fim = j >= 0 ? ls[j + 1]! : null;
  const confirmado = fim !== null && fim.t - ls[j]!.t <= lacunaMs && ref - fim.t <= fimRecenteMs;
  return { estado: 'sem-vertimento', atual: ponto(atual), fim: confirmado ? ponto(fim) : null };
}
