import { z } from 'zod';
import { lembrar, TTL } from './cache';
import { comoDado, hojeSp, RE_DATA, ttlPorData, type Dado } from './comum';
import { arred, buscarJson, numero } from './http';

/**
 * SSD da SP Águas — séries temporais.
 *   GET https://sssp.spaguas.sp.gov.br/ssdsp/api-private/TimeSeries/{id}/Data/{de}/{ate}
 * Série 331 = transposição UHE Jaguari → Atibainha (Paraíba do Sul → Cantareira), m³/s diária.
 */

const BASE = 'https://sssp.spaguas.sp.gov.br/ssdsp/api-private/';
export const FONTE = 'SP Águas — SSD';
export const SERIE_TRANSPOSICAO = 331;

/**
 * Limite anual da transposição (hm³). Parâmetro regulatório: atualizar quando
 * sair novo comunicado da ANA/SP Águas (valor da referência).
 */
export const LIMITES_TRANSPOSICAO: Record<number, { vigente: number; anterior: number | null; doc: string }> = {
  2026: { vigente: 268.28, anterior: 162.0, doc: 'Comunicado Conjunto Nº 3/2026/DP-SEI' },
};

export type Ponto = { data: string; valor: number };
export type Serie = { id: number; nome: string | null; unidade: string | null; pontos: Ponto[] };

const esquema = z.looseObject({
  id: z.number().optional(),
  space: z.looseObject({ fullName: z.string().nullable().optional() }).nullable().optional(),
  variable: z.looseObject({ unit: z.looseObject({ symbol: z.string().nullable().optional() }).nullable().optional() }).nullable().optional(),
  dataCollection: z.array(z.looseObject({ dateTime: z.string().optional(), value: z.unknown() })).nullable().optional(),
});

/** Como aparece a fonte quando os dados vêm da reserva do SSD (a API da Sabesp). */
export const FONTE_RESERVA = 'SABESP — Mananciais (SSD indisponível)';
/** A série da Sabesp só substitui o SSD inteiro se começa até isto depois do início pedido (a Sabesp guarda desde 2000). */
const FOLGA_INICIO_DIAS = 40;

/**
 * Pontos (data, valor) da série no intervalo, sem nulos. Com o SSD fora (sem resposta,
 * só o dado antigo do cache ou a série vazia), a reserva é a API da Sabesp, nos locais e
 * variáveis que ela tem (hidrologia/represas-sabesp.ts; conferidos com o SSD em
 * 19/12/2026): o dado antigo do SSD é completado com os dias mais novos da Sabesp; sem
 * nenhum dado do SSD, vale a Sabesp se ela cobre o período (série histórica longa, como
 * as das médias de longo termo, não sai cortada). Pedido da Sala em 19/12/2026.
 */
export async function serie(id: number, de: string, ate: string): Promise<Dado<Serie>> {
  const s = await serieSsd(id, de, ate);
  if (s.ok && !s.desatualizado && s.dados.pontos.length) return s;
  const reserva = await reservaSabesp(id, de, ate, s.ok ? s.dados.pontos : []).catch(() => null);
  return reserva ?? s;
}

async function reservaSabesp(id: number, de: string, ate: string, antigos: Ponto[]): Promise<Dado<Serie> | null> {
  const c = await catalogo();
  const item = c.ok ? c.dados.find((x) => x.id === id) : undefined;
  if (!item || item.variavelId === null) return null;
  const { serieSabesp } = await import('../hidrologia/represas-sabesp');
  const ultimoAntigo = antigos.at(-1)?.data;
  const inicio = ultimoAntigo && ultimoAntigo >= de ? ultimoAntigo : de;
  const novos = await serieSabesp(item.spaceId, item.variavelId, item.frequencia, inicio, ate);
  if (!novos?.length) return null;
  let pontos: Ponto[];
  if (antigos.length) {
    pontos = [...antigos.filter((p) => p.data < novos[0]!.data), ...novos];
  } else {
    const limite = new Date(Date.parse(`${de}T00:00:00Z`) + FOLGA_INICIO_DIAS * 86_400_000).toISOString().slice(0, 10);
    if (novos[0]!.data > limite) return null;
    pontos = novos;
  }
  return { ok: true, dados: { id, nome: item.space || null, unidade: item.unidade || null, pontos }, fonte: FONTE_RESERVA, obtidoEm: new Date(), desatualizado: false };
}

async function serieSsd(id: number, de: string, ate: string): Promise<Dado<Serie>> {
  if (!Number.isInteger(id) || id <= 0 || !RE_DATA.test(de) || !RE_DATA.test(ate)) throw new Error('Parâmetros de série inválidos.');
  const l = await lembrar('ssd', `serie:${id}:${de}:${ate}`, ttlPorData(ate, TTL.hora, TTL.historico), async () => {
    const r = esquema.safeParse(await buscarJson(`${BASE}TimeSeries/${id}/Data/${de}/${ate}`));
    if (!r.success) throw new Error('formato inesperado do SSD');
    const pontos: Ponto[] = [];
    for (const p of r.data.dataCollection ?? []) {
      const v = numero(p.value);
      const d = (p.dateTime ?? '').slice(0, 10);
      if (v !== null && RE_DATA.test(d)) pontos.push({ data: d, valor: v });
    }
    return { id, nome: r.data.space?.fullName ?? null, unidade: r.data.variable?.unit?.symbol ?? null, pontos };
  });
  return comoDado(FONTE, l);
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export type TransposicaoAno = {
  ano: number;
  atualizadoEm: string | null;
  meses: { mes: number; nome: string; mediaM3s: number; volumeHm3: number }[];
  mediaAnoM3s: number | null;
  acumuladoHm3: number;
  limite: { vigente: number; anterior: number | null; doc: string; restanteHm3: number; dentro: boolean } | null;
};

/** Operação da transposição no ano: média e volume mês a mês, acumulado e limite anual. */
export async function transposicaoAno(ate = hojeSp()): Promise<Dado<TransposicaoAno>> {
  const ano = Number(ate.slice(0, 4));
  const s = await serie(SERIE_TRANSPOSICAO, `${ano}-01-01`, ate);
  if (!s.ok) return s;

  const soma = Array<number>(12).fill(0);
  const dias = Array<number>(12).fill(0);
  let atualizadoEm: string | null = null;
  for (const p of s.dados.pontos) {
    const m = Number(p.data.slice(5, 7)) - 1;
    soma[m]! += p.valor;
    dias[m]! += 1;
    if (!atualizadoEm || p.data > atualizadoEm) atualizadoEm = p.data;
  }
  const meses = soma.flatMap((sm, m) =>
    dias[m] ? [{ mes: m + 1, nome: MESES[m]!, mediaM3s: arred(sm / dias[m]!, 2), volumeHm3: arred((sm * 86_400) / 1e6, 2) }] : [],
  );
  const totalDias = dias.reduce((a, b) => a + b, 0);
  const acumulado = (soma.reduce((a, b) => a + b, 0) * 86_400) / 1e6; // m³/s·dia → hm³
  const cfg = LIMITES_TRANSPOSICAO[ano];
  return {
    ...s,
    dados: {
      ano,
      atualizadoEm,
      meses,
      mediaAnoM3s: totalDias ? arred(soma.reduce((a, b) => a + b, 0) / totalDias, 2) : null,
      acumuladoHm3: arred(acumulado, 2),
      limite: cfg
        ? { ...cfg, restanteHm3: arred(Math.max(0, cfg.vigente - acumulado), 2), dentro: acumulado <= cfg.vigente }
        : null,
    },
  };
}

// ---------------------------------------------------------------- catálogo

export const FREQ_DIARIA = 1;
export const FREQ_MENSAL = 2;

export type SerieCatalogo = {
  id: number;
  spaceId: number;
  space: string;
  spaceTipo: string;
  variavel: string;
  /** id da variável no SSD (o mesmo dos diagramas: data-variable-id) */
  variavelId: number | null;
  unidade: string;
  frequencia: number;
  inicio: string | null;
};

const itemCatalogo = z.looseObject({
  id: z.number(),
  space: z.looseObject({
    id: z.number(),
    shortName: z.string().nullable().optional(),
    fullName: z.string().nullable().optional(),
    spaceType: z.string().nullable().optional(),
  }),
  variable: z.looseObject({ id: z.number().optional(), name: z.string(), unit: z.looseObject({ symbol: z.string().nullable().optional() }).nullable().optional() }),
  frequencyPeriod: z.number().nullable().optional(),
  startAt: z.string().nullable().optional(),
});

/** Catálogo completo de séries do SSD (sistemas, reservatórios, ETAs, postos...). Guardado por 1 dia. */
export async function catalogo(): Promise<Dado<SerieCatalogo[]>> {
  // v2: com o id da variável (a chave antiga, sem ele, fica sem uso)
  const l = await lembrar('ssd', 'catalogo:v2', 86_400, async () => {
    const bruto = await buscarJson(`${BASE}TimeSeries`, { timeoutMs: 20_000 });
    const saida: SerieCatalogo[] = [];
    for (const s of Array.isArray(bruto) ? bruto : [bruto]) {
      const r = itemCatalogo.safeParse(s);
      if (!r.success) continue; // item incompleto: fica de fora, como no PHP
      const d = r.data;
      saida.push({
        id: d.id,
        spaceId: d.space.id,
        space: d.space.shortName ?? d.space.fullName ?? '',
        spaceTipo: d.space.spaceType ?? '',
        variavel: d.variable.name,
        variavelId: d.variable.id ?? null,
        unidade: d.variable.unit?.symbol ?? '',
        frequencia: d.frequencyPeriod ?? FREQ_DIARIA,
        inicio: d.startAt ? d.startAt.slice(0, 10) : null,
      });
    }
    return saida.length ? saida : null;
  });
  return comoDado(FONTE, l);
}

/** Id da série de um local (space) por variável, unidade e frequência; null se o SSD não tem. */
export async function idSerieDoSpace(spaceId: number, variavel: string, unidade: string, frequencia: number): Promise<number | null> {
  const c = await catalogo();
  if (!c.ok) throw new Error(c.mensagem);
  return c.dados.find((s) => s.spaceId === spaceId && s.variavel === variavel && s.unidade === unidade && s.frequencia === frequencia)?.id ?? null;
}
