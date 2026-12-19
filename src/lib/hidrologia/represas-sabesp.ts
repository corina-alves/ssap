import { somarDias } from '../integracoes/comum';
import { arred } from '../integracoes/http';
import { elementosDoDia, ID_CANTAREIRA, mediaMesElemento, type ValoresElementos } from '../integracoes/sabesp';
import type { Ponto } from '../integracoes/ssd';
import { pontosDiarios, valoresDiagrama, VAR } from './painel-interativo';

/**
 * Represas e estruturas dos sistemas produtores pela API da Sabesp (Mananciais),
 * nos mesmos locais (space) e variáveis do SSD. Os sumários saem com os dados
 * das 07h: a Sabesp publica o dia às 07h e o SSD, que traz os mesmos números,
 * só depois das 09h (pedidos da Sala em 18/12/2026: Cantareira e Alto Tietê).
 *
 * O dia D da Sabesp é o período de 07h de D−1 às 07h de D: cota e volume são os
 * das 07h de D; as vazões, médias do período. Conferido em 18/12/2026 (14 a
 * 18/12 no Cantareira, 16 a 18/12 no Alto Tietê): cota, volume, afluência,
 * vazão natural, descarregada, chuva e as vazões dos túneis no SSD são os da
 * Sabesp, dia a dia. A defluência do SSD é a descarregada mais o que a represa
 * entrega ao sistema (ENTREGA).
 */

/** Variável do SSD → parâmetro da Sabesp ({API}parametros). */
const PARAMETRO: Readonly<Partial<Record<number, number>>> = {
  [VAR.chuva]: 1,
  [VAR.vazao]: 3,
  [VAR.afluente]: 691, // Vazão Afluente
  [VAR.descarregada]: 689, // Vazão Jusante
  [VAR.natural]: 690,
  [VAR.captada]: 687,
  [VAR.volumeTotal]: 686,
  [VAR.volumePct]: 684, // Volume Útil Armazenado (%)
  [VAR.volumeHm3]: 685, // Volume Útil Armazenado (hm³)
  [VAR.nivel]: 2,
};

/** [elemento, parâmetro] da Sabesp. */
type Valor = readonly [number, number];

type Config = {
  /** Sistema da Sabesp ({API}sistemas). */
  sistema: number;
  /** Local do SSD (space) → elemento da Sabesp no sistema. */
  elemento: Readonly<Record<number, number>>;
  /** Represa → o que ela entrega ao sistema além da descarga (entra na defluência, como no SSD); sem a chave: sem defluência. */
  entrega: Readonly<Record<number, readonly Valor[]>>;
  /** Elementos que vêm junto, para quem lê o dia inteiro (estações de transferência, ETAs...). */
  extras?: readonly number[];
};

/** Valores de um dia da Sabesp (AAAA-MM-DD do período que termina às 07h dele). */
export type DiaSabesp = { data: string; valores: ValoresElementos };

/** Dias buscados até a data: ela, para o valor, e os dois anteriores, para a variação e para o dia que ainda não saiu. */
const DIAS = 3;

export type FonteSabesp = ReturnType<typeof fonteSabesp>;

/** Leitura de represas de um sistema da Sabesp na forma do SSD (pontos diários e valores dos diagramas). */
export function fonteSabesp(cfg: Config) {
  const elementos = [
    ...new Set([...Object.values(cfg.elemento), ...Object.values(cfg.entrega).flatMap((vs) => vs.map(([e]) => e)), ...(cfg.extras ?? [])]),
  ].sort((a, b) => a - b);

  /** A Sabesp tem o local e a variável? */
  function tem(space: number, v: number): boolean {
    if (cfg.elemento[space] === undefined) return false;
    return v === VAR.defluente ? cfg.entrega[space] !== undefined : PARAMETRO[v] !== undefined;
  }

  /** Valor de um local e variável do SSD nos valores de um dia da Sabesp; null se não tem (nunca zero no lugar). */
  function valor(dia: ValoresElementos, space: number, v: number): number | null {
    const el = cfg.elemento[space];
    if (el === undefined) return null;
    if (v === VAR.defluente) {
      const entrega = cfg.entrega[space];
      const desc = valor(dia, space, VAR.descarregada);
      if (entrega === undefined || desc === null) return null;
      let total = desc;
      for (const [e, p] of entrega) {
        const x = dia[`${e}:${p}`];
        if (x === undefined) return null;
        total += x;
      }
      return arred(total, 3);
    }
    const p = PARAMETRO[v];
    return p === undefined ? null : (dia[`${el}:${p}`] ?? null);
  }

  /** Pontos de um local e variável nos dias publicados. */
  function pontosDosDias(ds: DiaSabesp[], space: number, v: number): Ponto[] {
    return ds.flatMap((d) => {
      const x = valor(d.valores, space, v);
      return x === null ? [] : [{ data: d.data, valor: x }];
    });
  }

  /** Os dias publicados até a data (do mais antigo ao mais novo); null se a Sabesp não respondeu em nenhum. */
  async function dias(data: string): Promise<DiaSabesp[] | null> {
    const datas = Array.from({ length: DIAS }, (_, i) => somarDias(data, i - DIAS + 1));
    let falhas = 0;
    const rs = await Promise.all(
      datas.map((d) =>
        elementosDoDia(cfg.sistema, d, elementos).catch(() => {
          falhas++;
          return null;
        }),
      ),
    );
    if (falhas === DIAS) return null;
    return datas.flatMap((d, i) => (rs[i] ? [{ data: d, valores: rs[i]! }] : []));
  }

  /**
   * Pontos diários de um local e variável até `ate` pela Sabesp, na assinatura de
   * pontosDiarios (o `de` do SSD não se aplica: são os 3 dias até `ate`). Local
   * que a Sabesp não tem, ou a Sabesp fora: o SSD.
   */
  async function pontos(space: number, v: number, de: string, ate: string): Promise<Ponto[]> {
    if (!tem(space, v)) return pontosDiarios(space, v, de, ate);
    const ds = await dias(ate);
    return ds === null ? pontosDiarios(space, v, de, ate) : pontosDosDias(ds, space, v);
  }

  /**
   * Os valores do SSD de um diagrama (os de valoresDiagrama) pela Sabesp, no dia
   * `data`: o último dia publicado até ele e, na vazão descarregada, a média do
   * mês (série mensal da Sabesp). Par que a Sabesp não tem, ou a Sabesp fora: o SSD.
   */
  async function valoresDoDiagrama(pares: [number, number][], data: string): Promise<Record<string, { valor: number; data: string } | null>> {
    const naSabesp = pares.filter(([s, v]) => tem(s, v));
    const ds = naSabesp.length ? await dias(data) : null;
    if (ds === null) return valoresDiagrama(pares, data);
    const resto = pares.filter(([s, v]) => !tem(s, v));
    const saida = resto.length ? await valoresDiagrama(resto, data) : {};
    for (const [space, v] of naSabesp) {
      const ult = pontosDosDias(ds, space, v).at(-1);
      saida[`${space}:${v}`] = ult ? { valor: ult.valor, data: ult.data } : null;
    }
    await Promise.all(
      naSabesp
        .filter(([, v]) => v === VAR.descarregada)
        .map(async ([space, v]) => {
          saida[`${space}:${v}:mes`] = await mediaMesElemento(cfg.elemento[space]!, PARAMETRO[v]!, data).catch(() => null);
        }),
    );
    return saida;
  }

  return { tem, valor, pontosDosDias, dias, pontos, valoresDoDiagrama };
}

/** Sistema Cantareira (id 64). */
export const CANTAREIRA_SABESP = fonteSabesp({
  sistema: ID_CANTAREIRA,
  elemento: {
    20: 1, // Jaguari/Jacareí
    15: 3, // Cachoeira
    12: 4, // Atibainha
    22: 5, // Paiva Castro
    11: 6, // Águas Claras
    45: 7, // Túnel 5 (Atibainha → Juqueri)
    46: 8, // Túnel 6 (Cachoeira → Atibainha)
    47: 9, // Túnel 7 (Jacareí → Cachoeira)
    40: 36, // EEAB Santa Inês (Paiva Castro → Águas Claras)
  },
  entrega: {
    20: [[9, 3]], // Túnel 7
    15: [[8, 3]], // Túnel 6
    12: [[7, 3]], // Túnel 5
    22: [[36, 3]], // EEAB Santa Inês
  },
});

/** Elementos do Alto Tietê lidos à parte (diagnóstico de Taiaçupeba no sumário do Tietê–Pinheiros). */
export const ELEMENTO_AT = { taiacupeba: 14, etaTaiacupeba: 24, transferenciaJundiaiTaiacupeba: 360 } as const;

/**
 * Sistema Alto Tietê (id 65). Defluência como no SSD (conferida de 16 a 18/12/2026):
 * Paraitinga e Ponte Nova, só a descarga; Biritiba, mais a "Q Biritiba - Dique
 * Biritiba"; Jundiaí, mais o Túnel 3 (para Taiaçupeba); Taiaçupeba, mais a vazão
 * captada pela ETA Taiaçupeba.
 */
export const ALTO_TIETE_SABESP = fonteSabesp({
  sistema: 65,
  elemento: {
    26: 11, // Ponte Nova
    23: 10, // Paraitinga
    14: 12, // Biritiba
    21: 13, // Jundiaí
    32: ELEMENTO_AT.taiacupeba,
  },
  entrega: {
    26: [],
    23: [],
    14: [[85, 3]], // Q Biritiba - Dique Biritiba
    21: [[42, 3]], // Túnel 3
    32: [[ELEMENTO_AT.etaTaiacupeba, 687]], // ETA Taiaçupeba: vazão captada
  },
  // a estação da transferência Jundiaí–Taiaçupeba: vazão medida no canal (o Túnel 3 é o dado operacional)
  extras: [ELEMENTO_AT.transferenciaJundiaiTaiacupeba],
});

// nomes usados pelo sumário do Cantareira
export const pontosCantareira = CANTAREIRA_SABESP.pontos;
export const valoresDiagramaCantareira = CANTAREIRA_SABESP.valoresDoDiagrama;
