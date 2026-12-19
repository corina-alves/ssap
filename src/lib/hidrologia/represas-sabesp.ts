import { somarDias } from '../integracoes/comum';
import { arred } from '../integracoes/http';
import { elementosDoDia, ID_CANTAREIRA, mediaMesElemento, serieElemento, type ValoresElementos } from '../integracoes/sabesp';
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
  /** Variáveis de um local que a Sabesp publica com outra conta (fica no SSD): conferido com o cache do SSD em 19/12/2026. */
  excluir?: Readonly<Record<number, readonly number[]>>;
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
    if (cfg.elemento[space] === undefined || cfg.excluir?.[space]?.includes(v)) return false;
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
    const daSabesp = ds === null ? [] : pontosDosDias(ds, space, v);
    // Sabesp fora, ou sem o valor nos dias publicados: o SSD (os mesmos números, publicados depois das 09h)
    return daSabesp.length ? daSabesp : pontosDiarios(space, v, de, ate).catch(() => []);
  }

  /**
   * Os valores do SSD de um diagrama (os de valoresDiagrama) pela Sabesp, no dia
   * `data`: o último dia publicado até ele e, na vazão descarregada, a média do
   * mês (série mensal da Sabesp). Par que a Sabesp não tem, a Sabesp fora ou um
   * valor que ela não publicou: o do SSD, par a par.
   */
  async function valoresDoDiagrama(pares: [number, number][], data: string): Promise<Record<string, { valor: number; data: string } | null>> {
    const naSabesp = pares.filter(([s, v]) => tem(s, v));
    const ds = naSabesp.length ? await dias(data) : null;
    if (ds === null) return valoresDiagrama(pares, data);
    const saida: Record<string, { valor: number; data: string } | null> = {};
    const peloSsd = pares.filter(([s, v]) => !tem(s, v));
    for (const [space, v] of naSabesp) {
      const ult = pontosDosDias(ds, space, v).at(-1);
      if (ult) saida[`${space}:${v}`] = { valor: ult.valor, data: ult.data };
      else peloSsd.push([space, v]);
    }
    const semMes: [number, number][] = [];
    await Promise.all(
      naSabesp
        .filter(([s, v]) => v === VAR.descarregada && saida[`${s}:${v}`])
        .map(async ([space, v]) => {
          const mes = await mediaMesElemento(cfg.elemento[space]!, PARAMETRO[v]!, data).catch(() => null);
          if (mes) saida[`${space}:${v}:mes`] = mes;
          else semMes.push([space, v]);
        }),
    );
    // o que faltou na Sabesp vem do SSD (a média do mês da descarregada vem junto com o valor do dia)
    const doSsd = peloSsd.length || semMes.length ? await valoresDiagrama([...peloSsd, ...semMes], data) : {};
    for (const [space, v] of peloSsd) {
      saida[`${space}:${v}`] = doSsd[`${space}:${v}`] ?? null;
      if (v === VAR.descarregada) saida[`${space}:${v}:mes`] = doSsd[`${space}:${v}:mes`] ?? null;
    }
    for (const [space, v] of semMes) saida[`${space}:${v}:mes`] = doSsd[`${space}:${v}:mes`] ?? null;
    return saida;
  }

  /**
   * Série de um local e variável do SSD pela Sabesp no período (frequência do SSD:
   * FREQ_DIARIA = 1, FREQ_MENSAL = 2), nas datas do SSD. A defluência soma a descarga
   * e o que a represa entrega, dia a dia (só os dias com todas as parcelas). null: a
   * Sabesp não tem o local/variável ou não respondeu.
   */
  async function serie(space: number, v: number, frequencia: number, de: string, ate: string): Promise<Ponto[] | null> {
    if (!tem(space, v)) return null;
    const tipo = frequencia === 2 ? 'mensal' : 'diario';
    const el = cfg.elemento[space]!;
    if (v !== VAR.defluente) return serieElemento(el, PARAMETRO[v]!, tipo, de, ate);
    const partes = await Promise.all([[el, PARAMETRO[VAR.descarregada]!] as const, ...cfg.entrega[space]!].map(([e, p]) => serieElemento(e, p, tipo, de, ate)));
    if (partes.some((p) => p === null)) return null;
    const [base, ...resto] = partes as Ponto[][];
    const mapas = resto.map((p) => new Map(p.map((x) => [x.data, x.valor])));
    return base!.flatMap((p) => {
      let total = p.valor;
      for (const m of mapas) {
        const x = m.get(p.data);
        if (x === undefined) return [];
        total += x;
      }
      return [{ data: p.data, valor: arred(total, 3) }];
    });
  }

  return { tem, valor, pontosDosDias, dias, pontos, valoresDoDiagrama, serie };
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
    3: ID_CANTAREIRA, // o sistema
    34: 35, // UHE Jaguari / Represa Jaguari (Paraíba do Sul)
    44: 48, // UHE Jaguari → Atibainha: EEAB Jaguari (transposição)
    52: 22, // ETA Guaraú: vazão captada
    58: 395, // Rio Jaguari em Buenópolis
    59: 400, // Rio Atibaia, captação Valinhos
    60: 398, // Rio Atibaia em Atibaia
    61: 56, // Posto F-25bT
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
    // túneis, elevatórias, captação e postos do diagrama da Bacia do Alto Tietê (vazão; a captação, vazão captada)
    200: 39, // EEAB Biritiba
    42: 85, // Q Biritiba - Dique Biritiba
    43: 42, // Túnel 3 (Jundiaí → Taiaçupeba)
    201: 40, // EEAB Guaió
    56: ELEMENTO_AT.etaTaiacupeba, // captação da ETA Taiaçupeba
    68: 82, // Q AT7 (posto AT-7, Rio Tietê)
    69: 57, // Posto AT-9 (Cia. Suzano)
    73: 58, // Posto AT-18 (Santa Catarina)
    1: 65, // o sistema
    300: 32, // Dique Biritiba (nível)
    301: 59, // Posto AT-27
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

/** Sistema Guarapiranga (id 66): a represa, as elevatórias que a reforçam e a captação da ETA Alto da Boa Vista. */
export const GUARAPIRANGA_SABESP = fonteSabesp({
  sistema: 66,
  elemento: {
    19: 15, // Guarapiranga
    62: 37, // EEAB Capivari
    63: 38, // EEAB Taquacetuba
    48: 23, // ETA ABV: vazão captada
    5: 66, // o sistema
    13: 17, // Billings (volume e cota publicados pela Sabesp)
    17: 16, // Capivari
  },
  entrega: {},
});

/** Sistema Rio Grande (id 68): a represa e as elevatórias Rio Grande (→ Taiaçupeba) e Rio Pequeno (Billings → Rio Grande). */
export const RIO_GRANDE_SABESP = fonteSabesp({
  sistema: 68,
  elemento: {
    31: 20, // Rio Grande
    38: 41, // EEAB Rio Grande
    39: 43, // EEAB Rio Pequeno
    8: 68, // o sistema
    28: 30, // Ribeirão da Estiva
    53: 29, // ETA Rib. da Estiva: vazão captada
    54: 25, // ETA Rio Grande: vazão captada
  },
  entrega: {},
});

/** Sistema Cotia (id 67). */
export const COTIA_SABESP = fonteSabesp({
  sistema: 67,
  elemento: {
    4: 67, // o sistema
    25: 18, // Pedro Beicht
    27: 19, // Cachoeira da Graça
    30: 31, // Isolina
    49: 27, // ETA Alto Cotia: vazão captada
    50: 28, // ETA Baixo Cotia: vazão captada
  },
  entrega: {},
});

/** Sistema Rio Claro (id 69). */
export const RIO_CLARO_SABESP = fonteSabesp({
  sistema: 69,
  elemento: {
    7: 69, // o sistema
    29: 21, // Ribeirão do Campo
    51: 26, // ETA Casa Grande: vazão captada
    35: 46, // Km 76 (captação)
    36: 47, // Poço Preto (captação)
    37: 45, // Guaratuba (EEAB)
    308: 76, // Km 76 (posto: Q Jus km76)
  },
  entrega: {},
});

/** Sistema São Lourenço (id 72). */
export const SAO_LOURENCO_SABESP = fonteSabesp({
  sistema: 72,
  elemento: {
    9: 72, // o sistema
    16: 33, // Cachoeira do França
    55: 34, // ETA Vargem Grande (São Lourenço): vazão captada
  },
  entrega: {},
});

/** Sistema Integrado Metropolitano (id 75; "Sabesp RMSP" no SSD). A vazão captada do SSD é outra conta: fica no SSD. */
export const SIM_SABESP = fonteSabesp({
  sistema: 75,
  elemento: { 10: 75 },
  entrega: {},
  excluir: { 10: [VAR.captada] },
});

/** Todos os sistemas da Sabesp com locais do SSD (um local está em um só). */
export const FONTES_SABESP: readonly FonteSabesp[] = [
  CANTAREIRA_SABESP,
  ALTO_TIETE_SABESP,
  GUARAPIRANGA_SABESP,
  RIO_GRANDE_SABESP,
  COTIA_SABESP,
  RIO_CLARO_SABESP,
  SAO_LOURENCO_SABESP,
  SIM_SABESP,
];

/** A Sabesp tem este local e variável do SSD (em algum sistema)? */
export const temNaSabesp = (space: number, v: number) => FONTES_SABESP.some((f) => f.tem(space, v));

/**
 * Série de um local e variável do SSD pela Sabesp (a reserva do SSD em integracoes/ssd.ts):
 * null se nenhum sistema da Sabesp tem o local e a variável, ou se ela não respondeu.
 */
export async function serieSabesp(space: number, v: number, frequencia: number, de: string, ate: string): Promise<Ponto[] | null> {
  const f = FONTES_SABESP.find((x) => x.tem(space, v));
  return f ? f.serie(space, v, frequencia, de, ate) : null;
}

// nomes usados pelo sumário do Cantareira
export const pontosCantareira = CANTAREIRA_SABESP.pontos;

/**
 * Valores do SSD dos diagramas unifilares (os de valoresDiagrama) com a API da
 * Sabesp na frente: cada par vai ao sistema da Sabesp que tem o local (FONTES_SABESP)
 * e, o que ela não tiver, não publicar ou com ela fora, ao SSD
 * (par a par, ver valoresDoDiagrama); par de local que a Sabesp não tem
 * (Paraíba do Sul, transposição...), direto ao SSD. Pedido da Sala em 19/12/2026,
 * com o SSD fora do ar.
 */
export async function valoresDiagramaComSabesp(pares: [number, number][], data: string): Promise<Record<string, { valor: number; data: string } | null>> {
  if (!pares.length) return {};
  const fontes = FONTES_SABESP;
  const grupos = fontes.map((f) => pares.filter(([s, v]) => f.tem(s, v)));
  const resto = pares.filter(([s, v]) => !fontes.some((f) => f.tem(s, v)));
  const partes = await Promise.all([
    ...fontes.map((f, i) => (grupos[i]!.length ? f.valoresDoDiagrama(grupos[i]!, data) : Promise.resolve({}))),
    resto.length ? valoresDiagrama(resto, data) : Promise.resolve({}),
  ]);
  return Object.assign({}, ...partes);
}
