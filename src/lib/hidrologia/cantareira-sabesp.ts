import { somarDias } from '../integracoes/comum';
import { arred } from '../integracoes/http';
import { elementosDoDia, ID_CANTAREIRA, mediaMesElemento, type ValoresElementos } from '../integracoes/sabesp';
import type { Ponto } from '../integracoes/ssd';
import { pontosDiarios, valoresDiagrama, VAR } from './painel-interativo';

/**
 * Represas e estruturas do Sistema Cantareira pela API da Sabesp (Mananciais),
 * nos mesmos locais e variáveis do SSD. O Sumário Executivo do Cantareira sai
 * com os dados das 07h: a Sabesp publica o dia às 07h e o SSD, que traz os
 * mesmos números, só depois das 09h (pedido da Sala em 18/12/2026).
 *
 * Conferido em 18/12/2026, de 14 a 18/12: cota, volume, afluência, vazão
 * natural, descarregada, chuva e as vazões dos túneis no SSD são os da Sabesp,
 * dia a dia. A defluência do SSD é a descarregada mais a vazão da estrutura por
 * onde a represa entrega água ao sistema (SAIDA).
 */

/** Local do SSD (space) → elemento da Sabesp no Sistema Cantareira (id 64). */
export const ELEMENTO_SABESP: Readonly<Record<number, number>> = {
  20: 1, // Jaguari/Jacareí
  15: 3, // Cachoeira
  12: 4, // Atibainha
  22: 5, // Paiva Castro
  11: 6, // Águas Claras
  45: 7, // Túnel 5 (Atibainha → Juqueri)
  46: 8, // Túnel 6 (Cachoeira → Atibainha)
  47: 9, // Túnel 7 (Jacareí → Cachoeira)
  40: 36, // EEAB Santa Inês (Paiva Castro → Águas Claras)
};

/** Variável do SSD → parâmetro da Sabesp ({API}parametros). */
const PARAMETRO: Readonly<Partial<Record<number, number>>> = {
  [VAR.chuva]: 1,
  [VAR.vazao]: 3,
  [VAR.afluente]: 691, // Vazão Afluente
  [VAR.descarregada]: 689, // Vazão Jusante
  [VAR.natural]: 690,
  [VAR.volumeTotal]: 686,
  [VAR.volumePct]: 684, // Volume Útil Armazenado (%)
  [VAR.volumeHm3]: 685, // Volume Útil Armazenado (hm³)
  [VAR.nivel]: 2,
};

/** Represa → estrutura por onde ela entrega água ao sistema (entra na defluência, como no SSD). */
const SAIDA: Readonly<Record<number, number>> = { 20: 47, 15: 46, 12: 45, 22: 40 };

const ELEMENTOS = [...new Set(Object.values(ELEMENTO_SABESP))];

/** A Sabesp tem o local e a variável? */
export function temNaSabesp(space: number, v: number): boolean {
  if (ELEMENTO_SABESP[space] === undefined) return false;
  return v === VAR.defluente ? SAIDA[space] !== undefined : PARAMETRO[v] !== undefined;
}

/** Valor de um local e variável do SSD nos valores de um dia da Sabesp; null se não tem. */
export function valorSabesp(dia: ValoresElementos, space: number, v: number): number | null {
  const el = ELEMENTO_SABESP[space];
  if (el === undefined) return null;
  if (v === VAR.defluente) {
    const saida = SAIDA[space];
    const desc = valorSabesp(dia, space, VAR.descarregada);
    const entrega = saida === undefined ? null : valorSabesp(dia, saida, VAR.vazao);
    return desc === null || entrega === null ? null : arred(desc + entrega, 3);
  }
  const p = PARAMETRO[v];
  return p === undefined ? null : (dia[`${el}:${p}`] ?? null);
}

/** Dias buscados até a data: ela, para o valor, e os dois anteriores, para a variação e para o dia que ainda não saiu. */
const DIAS = 3;

type Dia = { data: string; valores: ValoresElementos };

/** Os dias publicados (do mais antigo ao mais novo); null se a Sabesp não respondeu em nenhum. */
async function dias(data: string): Promise<Dia[] | null> {
  const datas = Array.from({ length: DIAS }, (_, i) => somarDias(data, i - DIAS + 1));
  let falhas = 0;
  const rs = await Promise.all(
    datas.map((d) =>
      elementosDoDia(ID_CANTAREIRA, d, ELEMENTOS).catch(() => {
        falhas++;
        return null;
      }),
    ),
  );
  if (falhas === DIAS) return null;
  return datas.flatMap((d, i) => (rs[i] ? [{ data: d, valores: rs[i]! }] : []));
}

/** Pontos de um local e variável nos dias publicados. */
export function pontosDosDias(ds: Dia[], space: number, v: number): Ponto[] {
  return ds.flatMap((d) => {
    const x = valorSabesp(d.valores, space, v);
    return x === null ? [] : [{ data: d.data, valor: x }];
  });
}

/**
 * Pontos diários de um local e variável até `ate` pela Sabesp, na assinatura de
 * pontosDiarios (o `de` do SSD não se aplica: são os 3 dias até `ate`). Local
 * que a Sabesp não tem, ou a Sabesp fora: o SSD.
 */
export async function pontosCantareira(space: number, v: number, de: string, ate: string): Promise<Ponto[]> {
  if (!temNaSabesp(space, v)) return pontosDiarios(space, v, de, ate);
  const ds = await dias(ate);
  return ds === null ? pontosDiarios(space, v, de, ate) : pontosDosDias(ds, space, v);
}

/**
 * Os valores do SSD de um diagrama (os de valoresDiagrama) pela Sabesp, no dia
 * `data`: o último dia publicado até ele e, na vazão descarregada, a média do
 * mês (série mensal da Sabesp). Par que a Sabesp não tem, ou a Sabesp fora: o SSD.
 */
export async function valoresDiagramaCantareira(pares: [number, number][], data: string): Promise<Record<string, { valor: number; data: string } | null>> {
  const naSabesp = pares.filter(([s, v]) => temNaSabesp(s, v));
  const ds = naSabesp.length ? await dias(data) : null;
  if (ds === null) return valoresDiagrama(pares, data);
  const resto = pares.filter(([s, v]) => !temNaSabesp(s, v));
  const saida = resto.length ? await valoresDiagrama(resto, data) : {};
  for (const [space, v] of naSabesp) {
    const ult = pontosDosDias(ds, space, v).at(-1);
    saida[`${space}:${v}`] = ult ? { valor: ult.valor, data: ult.data } : null;
  }
  await Promise.all(
    naSabesp
      .filter(([, v]) => v === VAR.descarregada)
      .map(async ([space, v]) => {
        saida[`${space}:${v}:mes`] = await mediaMesElemento(ELEMENTO_SABESP[space]!, PARAMETRO[v]!, data).catch(() => null);
      }),
  );
  return saida;
}
