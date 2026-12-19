import { z } from 'zod';
import { lembrar, TTL } from './cache';
import { comoDado, hojeSp, somarDias, ttlPorData, type Dado } from './comum';
import { buscarJson, numero } from './http';

/**
 * SABESP — Mananciais: resumo diário dos Sistemas Produtores da RMSP.
 *   GET https://mananciais.sabesp.com.br/api/v4/sistemas/dados/resumo-diario/{AAAA-MM-DD}
 * O dia corrente costuma chegar vazio até a SABESP publicar; por isso o recuo.
 */

const BASE = 'https://mananciais.sabesp.com.br/api/v4/sistemas/dados/resumo-diario/';
export const FONTE = 'SABESP — Mananciais';

/** id → nome (74 = agregador e 71 = não identificado: ignorados, como na referência). */
export const SISTEMAS: Record<number, string> = {
  64: 'Cantareira',
  65: 'Alto Tietê',
  66: 'Guarapiranga',
  67: 'Cotia',
  68: 'Rio Grande',
  69: 'Rio Claro',
  72: 'São Lourenço',
  75: 'SIM',
};
export const ID_CANTAREIRA = 64;
export const ID_SIM = 75;

export type SistemaSabesp = {
  id: number;
  nome: string;
  data: string;
  volumePct: number | null;
  volumeHm3: number | null;
  variacaoVolume: number | null;
  chuvaDia: number | null;
  chuvaMes: number | null;
  chuvaMediaHistorica: number | null;
  vazaoNatural: number | null;
  vazaoNaturalMes: number | null;
  vazaoNaturalMediaHistorica: number | null;
  vazaoProduzida: number | null;
  vazaoCaptada: number | null;
  vazaoJusante: number | null;
  vazaoAfluente: number | null;
};

const esquema = z.object({
  data: z.array(z.looseObject({ idSistema: z.number(), date: z.string().optional() })).nullable().optional(),
});

function normalizarSistemas(json: unknown, ymd: string): SistemaSabesp[] | null {
  const r = esquema.safeParse(json);
  if (!r.success) throw new Error('formato inesperado da SABESP');
  const lista = r.data.data ?? [];
  if (!lista.length) return null; // dia ainda não publicado
  return lista
    .filter((s) => SISTEMAS[s.idSistema])
    .map((s) => {
      const n = (k: string) => numero((s as Record<string, unknown>)[k]);
      return {
        id: s.idSistema,
        nome: SISTEMAS[s.idSistema]!,
        data: (s.date ?? ymd).slice(0, 10),
        volumePct: n('volumeUtilArmazenadoPorcentagem'),
        volumeHm3: n('volumeUtilArmazenadoHm3'),
        variacaoVolume: n('variacaoVolumeUtil'),
        chuvaDia: n('chuva'),
        chuvaMes: n('chuvaAcumuladaNoMes'),
        chuvaMediaHistorica: n('chuvaMediaHistorica'),
        vazaoNatural: n('vazaoNatural'),
        vazaoNaturalMes: n('vazaoNaturalNoMes'),
        vazaoNaturalMediaHistorica: n('vazaoNaturalMediaHistorica'),
        vazaoProduzida: n('vazaoProduzida'),
        vazaoCaptada: n('vazaoCaptada'),
        vazaoJusante: n('vazaoJusante'),
        vazaoAfluente: n('vazaoAfluente'),
      };
    });
}

/** Resumo de um dia. null = dia sem dados publicados (ou fonte fora e sem reserva). */
export async function resumoDiario(ymd: string) {
  const buscar = async () => normalizarSistemas(await buscarJson(BASE + encodeURIComponent(ymd)), ymd);
  // Dia sem publicação: tenta de novo em 10 min (a SABESP publica ao longo do dia).
  const opcoes = { esperaFalhaSeg: 10 * 60 };
  const r = await lembrar('sabesp', `resumo:${ymd}`, ttlPorData(ymd, TTL.operacional, TTL.historico), buscar, opcoes);
  // Dia passado guardado pela metade (consultado de manhã, antes de a SABESP terminar de
  // publicar): com o prazo de dia passado ficaria assim para sempre. Na semana seguinte,
  // confere de novo a cada 30 min, numa chave à parte.
  const hoje = hojeSp();
  if (r && !diaCompleto(r.valor) && ymd < hoje && ymd >= somarDias(hoje, -7)) {
    const conferido = await lembrar('sabesp', `resumo-conferido:${ymd}`, TTL.operacional, buscar, opcoes);
    if (conferido && diaCompleto(conferido.valor)) return conferido;
  }
  return r;
}

/**
 * A SABESP publica o dia aos poucos (de manhã vêm só alguns sistemas, sem
 * volume). O dia só conta quando ao menos 5 dos 7 sistemas têm o volume.
 */
export function diaCompleto(sistemas: SistemaSabesp[]): boolean {
  return sistemas.filter((s) => s.id !== ID_SIM && s.volumePct !== null).length >= 5;
}

/**
 * Dia mais recente com dados completos, recuando até `maxDias`. As datas candidatas são
 * buscadas em paralelo (a SABESP pode estar lenta).
 */
export async function resumoRecente(ymd = hojeSp(), maxDias = 5): Promise<Dado<{ data: string; sistemas: SistemaSabesp[] }>> {
  const datas = Array.from({ length: maxDias + 1 }, (_, i) => somarDias(ymd, -i));
  const resultados = await Promise.all(datas.map((d) => resumoDiario(d)));
  const i = resultados.findIndex((r) => r && diaCompleto(r.valor));
  const r = i >= 0 ? resultados[i]! : null;
  return comoDado(FONTE, r && { ...r, valor: { data: datas[i]!, sistemas: r.valor } });
}

// ---------------------------------------------------------------- elementos de um sistema (represas, túneis, elevatórias)

const API = 'https://mananciais.sabesp.com.br/api/v4/';

/**
 * Valores de um dia dos elementos de um sistema: "idElemento:idParametro" → valor.
 *   GET {API}sistemas/{id}/elementos/dados/resumo-diario/{AAAA-MM-DD}
 * O dia D é o período de 07h de D−1 às 07h de D e sai às 07h (os dados do SSD,
 * os mesmos números, só depois das 09h). Catálogos: {API}elementos e {API}parametros.
 */
export type ValoresElementos = Record<string, number>;

const esquemaElementos = z.object({
  data: z.array(z.looseObject({ idElemento: z.number(), idParametro: z.number(), value: z.unknown() })).nullable().optional(),
});

/** Só os elementos pedidos (a resposta traz uns 160 valores). null: dia ainda não publicado. */
export function normalizarElementos(json: unknown, elementos: readonly number[]): ValoresElementos | null {
  const r = esquemaElementos.safeParse(json);
  if (!r.success) throw new Error('formato inesperado da SABESP');
  const quer = new Set(elementos);
  const saida: ValoresElementos = {};
  for (const m of r.data.data ?? []) {
    const v = numero(m.value);
    if (v !== null && quer.has(m.idElemento)) saida[`${m.idElemento}:${m.idParametro}`] = v;
  }
  return Object.keys(saida).length ? saida : null;
}

/**
 * Prazo do cache de um dia: o de hoje, 5 min (o "Atualizar" do sumário pega o
 * que a Sabesp publicou há pouco); a última semana, 30 min (a Sabesp ainda
 * consolida); antes disso, para sempre.
 */
function ttlDia(ymd: string): number {
  const hoje = hojeSp();
  if (ymd >= hoje) return 300;
  return ymd >= somarDias(hoje, -7) ? TTL.operacional : TTL.historico;
}

/** Valores de um dia dos elementos pedidos de um sistema; null se a Sabesp não publicou o dia (ou está fora e sem reserva). */
export async function elementosDoDia(sistema: number, ymd: string, elementos: readonly number[]): Promise<ValoresElementos | null> {
  const lista = [...new Set(elementos)].sort((a, b) => a - b);
  const r = await lembrar(
    'sabesp',
    `elementos:${sistema}:${lista.join(',')}:${ymd}`,
    ttlDia(ymd),
    async () => normalizarElementos(await buscarJson(`${API}sistemas/${sistema}/elementos/dados/resumo-diario/${encodeURIComponent(ymd)}`), lista),
    // dia ainda não publicado: tenta de novo em 2 min
    { esperaFalhaSeg: 120 },
  );
  return r?.valor ?? null;
}

const esquemaSerie = z.object({ data: z.array(z.looseObject({ value: z.unknown() })).nullable().optional() });

/** Média do mês de `ymd` (do dia 1º até ele) de um parâmetro de um elemento: a série mensal da Sabesp. */
export async function mediaMesElemento(elemento: number, parametro: number, ymd: string): Promise<{ valor: number; data: string } | null> {
  const ini = `${ymd.slice(0, 8)}01`;
  const r = await lembrar('sabesp', `media-mes:${elemento}:${parametro}:${ymd}`, ttlDia(ymd), async () => {
    const j = esquemaSerie.safeParse(await buscarJson(`${API}elementos/${elemento}/dados/${parametro}/mensal/${ini}/${encodeURIComponent(ymd)}`));
    if (!j.success) throw new Error('formato inesperado da SABESP');
    const v = numero(j.data.data?.[0]?.value);
    return v === null ? null : { valor: v, data: ini };
  });
  return r?.valor ?? null;
}

const esquemaPontos = z.object({ data: z.array(z.looseObject({ date: z.string().optional(), value: z.unknown() })).nullable().optional() });

/**
 * Série de um parâmetro de um elemento no período (AAAA-MM-DD, inclusive):
 *   GET {API}elementos/{elemento}/dados/{parametro}/{diario|mensal}/{de}/{ate}
 * diária: o valor de cada dia (o dia D da Sabesp, como em elementosDoDia); mensal: a média
 * de cada mês, com a data do dia 1º. A Sabesp guarda a partir de 2000. [] se não há dado.
 */
export async function serieElemento(elemento: number, parametro: number, tipo: 'diario' | 'mensal', de: string, ate: string): Promise<{ data: string; valor: number }[] | null> {
  const r = await lembrar('sabesp', `serie:${tipo}:${elemento}:${parametro}:${de}:${ate}`, ttlDia(ate), async () => {
    const j = esquemaPontos.safeParse(await buscarJson(`${API}elementos/${elemento}/dados/${parametro}/${tipo}/${encodeURIComponent(de)}/${encodeURIComponent(ate)}`, { timeoutMs: 30_000 }));
    if (!j.success) throw new Error('formato inesperado da SABESP');
    const pontos: { data: string; valor: number }[] = [];
    for (const p of j.data.data ?? []) {
      const v = numero(p.value);
      const d = (p.date ?? '').slice(0, 10);
      if (v !== null && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= de && d <= ate) pontos.push({ data: d, valor: v });
    }
    return pontos.sort((a, b) => a.data.localeCompare(b.data));
  });
  return r?.valor ?? null;
}

/** Resumos de vários dias (séries: curva de contingência, evolução). Busca em lotes de 10. */
export async function resumosPeriodo(datas: string[]): Promise<Map<string, SistemaSabesp[]>> {
  const saida = new Map<string, SistemaSabesp[]>();
  for (let i = 0; i < datas.length; i += 10) {
    const lote = datas.slice(i, i + 10);
    const rs = await Promise.all(lote.map((d) => resumoDiario(d)));
    rs.forEach((r, j) => r && saida.set(lote[j]!, r.valor));
  }
  return saida;
}
