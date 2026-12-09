import 'server-only';
import { query } from '../db';
import { lembrar } from '../integracoes/cache';
import { anoAtual } from './selecao';

/**
 * Aba "Chuva do mês": cada UGRHI e cada município com o acumulado do mês, a chuva
 * máxima e a média histórica do mesmo mês. Lê só o que já está no banco.
 *
 *  - acumulado do mês: soma dos totais dos postos da área com o mês válido
 *    (critério padrão) ÷ número desses postos;
 *  - chuva máxima: o maior total entre esses postos;
 *  - média histórica: para cada ano de INICIO_HISTORICO até hoje, a mesma conta
 *    do acumulado; a média é a desses anos. Usa os dados que houver — acervo
 *    (até 2023) e telemetria (depois) —, sem mínimo de anos nem de cobertura,
 *    sem o mês em andamento (ainda incompleto) e sem o próprio mês avaliado (não
 *    se compara um mês com uma média que o inclui).
 */

export const INICIO_HISTORICO = 2015;
export type Escala = 'ugrhi' | 'municipio';
const AREA: Record<Escala, string> = { ugrhi: 'p.ugrhi', municipio: 'p.cod_ibge' };

export type LinhaMes = {
  codigo: number;
  acumulado: number | null;
  maxima: number | null;
  postoMaxima: { prefixo: string; nome: string | null; municipio: string | null } | null;
  postos: number;
  /** Mês em andamento: acumulado do dia 1 até este dia. */
  ateDia: number | null;
  historica: number | null;
  anos: number[];
  /** Acumulado ÷ média histórica × 100. */
  percentual: number | null;
};

type Observado = { codigo: number; maxima: string; prefixo: string; nome: string | null; municipio: string | null; acumulado: string; postos: number; ate_dia: number | null };
type Historica = { codigo: number; media: string; anos: number[] };

/** Acumulado do mês em cada área (só as linhas do mês: rápido). */
function observadoDoMes(escala: Escala, ano: number, mes: number): Promise<Observado[]> {
  const area = AREA[escala];
  return query<Observado>(
    `SELECT DISTINCT ON (${area}) ${area} AS codigo, c.total AS maxima, p.prefixo, p.nome, p.municipio,
            round(avg(c.total) OVER w, 1) AS acumulado, (count(*) OVER w)::int AS postos, max(c.ate_dia) OVER w AS ate_dia
       FROM clima_chuva_mes c JOIN clima_postos p ON p.id = c.posto_id
      WHERE c.ano = $1 AND c.mes = $2 AND c.valido_padrao AND c.total IS NOT NULL AND ${area} IS NOT NULL
     WINDOW w AS (PARTITION BY ${area})
      ORDER BY ${area}, c.total DESC, p.prefixo`,
    [ano, mes],
  );
}

/** Média histórica do mês em cada área (lê o mesmo mês de todos os anos: a parte pesada). */
function historicaDoMes(escala: Escala, ano: number, mes: number): Promise<Historica[]> {
  const area = AREA[escala];
  return query<Historica>(
    `SELECT codigo, round(avg(chuva), 1) AS media, array_agg(ano ORDER BY ano) AS anos
       FROM (SELECT ${area} AS codigo, c.ano, avg(c.total) AS chuva
               FROM clima_chuva_mes c JOIN clima_postos p ON p.id = c.posto_id
              WHERE c.mes = $1 AND c.ano BETWEEN $2 AND $3 AND c.ano <> $4 AND c.valido_padrao AND c.total IS NOT NULL AND c.ate_dia IS NULL AND ${area} IS NOT NULL
              GROUP BY 1, 2) anual
      GROUP BY codigo`,
    [mes, INICIO_HISTORICO, anoAtual(), ano],
  );
}

export async function chuvaDoMes(escala: Escala, ano: number, mes: number): Promise<Map<number, LinhaMes>> {
  const [observado, historica] = await Promise.all([observadoDoMes(escala, ano, mes), historicaDoMes(escala, ano, mes)]);
  return juntarMes(observado, historica);
}

function juntarMes(observado: readonly Observado[], historica: readonly Historica[]): Map<number, LinhaMes> {
  const r = new Map<number, LinhaMes>();
  const linha = (codigo: number): LinhaMes => {
    let l = r.get(codigo);
    if (!l) r.set(codigo, (l = { codigo, acumulado: null, maxima: null, postoMaxima: null, postos: 0, ateDia: null, historica: null, anos: [], percentual: null }));
    return l;
  };
  for (const o of observado) {
    Object.assign(linha(o.codigo), {
      acumulado: Number(o.acumulado),
      maxima: Number(o.maxima),
      postoMaxima: { prefixo: o.prefixo, nome: o.nome, municipio: o.municipio },
      postos: o.postos,
      ateDia: o.ate_dia,
    });
  }
  for (const h of historica) Object.assign(linha(h.codigo), { historica: Number(h.media), anos: h.anos });
  for (const l of r.values()) {
    if (l.acumulado !== null && l.historica) l.percentual = Math.round((1000 * l.acumulado) / l.historica) / 10;
  }
  return r;
}

/**
 * Anos (desde INICIO_HISTORICO) com algum posto válido. A consulta lê a tabela
 * inteira (775 mil linhas; de 0,8 a 15 s no desenvolvimento, conforme o cache do
 * banco), e a lista quase nunca muda. Por isso fica 1 h no cache das
 * integrações. A chave leva a última importação ou cálculo concluído
 * (`clima_execucoes`): depois de um deles, a lista é refeita na hora.
 */
async function anosComDado(): Promise<number[]> {
  const ler = async () =>
    (await query<{ ano: number }>('SELECT DISTINCT ano FROM clima_chuva_mes WHERE ano >= $1 AND valido_padrao ORDER BY ano DESC', [INICIO_HISTORICO])).map((a) => a.ano);
  const [exec] = await query<{ id: string | null }>("SELECT max(id)::text AS id FROM clima_execucoes WHERE situacao = 'concluida'");
  const l = await lembrar('climatologia', `anos:${INICIO_HISTORICO}:${exec?.id ?? 0}`, 60 * 60, ler);
  return l?.valor ?? ler(); // sem nada guardado e a consulta falhou: tenta direto (o erro aparece como antes)
}

/** Mês mais recente com algum posto válido, e os anos (desde INICIO_HISTORICO) que têm dado. */
export async function mesesDisponiveis(): Promise<{ recente: { ano: number; mes: number } | null; anos: number[] }> {
  const [recente, anos] = await Promise.all([
    query<{ ano: number; mes: number }>('SELECT ano, mes FROM clima_chuva_mes WHERE valido_padrao ORDER BY ano DESC, mes DESC LIMIT 1'),
    anosComDado(),
  ]);
  return { recente: recente[0] ?? null, anos };
}

// ---------------------------------------------------------------------------
// Defesa Civil: mês em andamento
// ---------------------------------------------------------------------------

/** Chuva do mês em andamento de cada área de uma escala (código da UGRHI ou IBGE → linha). */
export type MesAtual = { ano: number; mes: number; linhas: Map<number, LinhaMes> };

/**
 * Chuva do mês em andamento (do dia 1 até o último dia fechado) e média histórica
 * do mesmo mês, como na aba "Chuva do mês", para a tela da Defesa Civil. Só lê o
 * banco, nunca uma API. Leve:
 *  - o acumulado do mês lê só as linhas do mês e fica 30 min no cache;
 *  - a média histórica (a consulta pesada, ~2 s com o banco frio) não muda até o
 *    mês virar: é calculada uma vez por mês e fica guardada.
 * Se o banco falhar ou a climatologia ainda não tiver carga, volta vazio e a tela
 * mostra "sem dados"; vazio não fica guardado (tenta de novo depois de 1 min).
 */
const naoVazio = <T>(l: T[]) => (l.length ? l : null);

/**
 * Última carga ou cálculo concluído (scripts clima:*), 5 min no cache. Vai na
 * chave das médias guardadas por muito tempo: depois de uma carga, são refeitas.
 */
async function ultimaExecucao(): Promise<string> {
  const exec = await lembrar('climatologia', 'ultima-execucao', 5 * 60, async () => {
    const [e] = await query<{ id: string | null }>("SELECT max(id)::text AS id FROM clima_execucoes WHERE situacao = 'concluida'");
    return e?.id ?? '0';
  }).catch(() => null);
  return exec?.valor ?? '0';
}

export async function chuvaDoMesAtual(escala: Escala): Promise<MesAtual> {
  const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const [ano, mes] = hoje.split('-').map(Number) as [number, number];
  const exec = await ultimaExecucao();
  const [obs, hist] = await Promise.all([
    lembrar('climatologia', `mes-atual:${escala}:${hoje}`, 30 * 60, async () => naoVazio(await observadoDoMes(escala, ano, mes)), { esperaFalhaSeg: 60 }).catch(() => null),
    lembrar('climatologia', `media-historica:${escala}:${ano}-${mes}:${exec}`, 31 * 24 * 60 * 60, async () => naoVazio(await historicaDoMes(escala, ano, mes)), {
      esperaFalhaSeg: 60,
    }).catch(() => null),
  ]);
  return { ano, mes, linhas: juntarMes(obs?.valor ?? [], hist?.valor ?? []) };
}

/** Média histórica de cada mês (jan–dez) do estado (código 0) e de cada UGRHI, e os anos que entraram. */
export type HistoricaMeses = { medias: Map<number, (number | null)[]>; anos: [number, number] | null };

/**
 * Média histórica dos 12 meses, como na aba "Chuva do mês" (média simples dos
 * postos do mês em cada ano de INICIO_HISTORICO até hoje, depois a média dos
 * anos; sem `anoAvaliado` e sem mês em andamento), para o estado inteiro
 * (código 0: todos os postos de SP) e para cada UGRHI, numa consulta só. Para o
 * relatório em PDF; 1 dia no cache (refeita depois de uma carga).
 */
export async function historicaPorMes(anoAvaliado: number): Promise<HistoricaMeses> {
  type Linha = { ugrhi: number | null; mes: number; media: string; ini: number; fim: number };
  const ler = async () =>
    naoVazio(
      await query<Linha>(
        `SELECT ugrhi, mes, round(avg(chuva), 1) AS media, min(ano) AS ini, max(ano) AS fim
           FROM (SELECT p.ugrhi, c.mes, c.ano, avg(c.total) AS chuva
                   FROM clima_chuva_mes c JOIN clima_postos p ON p.id = c.posto_id
                  WHERE c.ano BETWEEN $1 AND $2 AND c.ano <> $3 AND c.valido_padrao AND c.total IS NOT NULL AND c.ate_dia IS NULL AND p.ugrhi IS NOT NULL
                  GROUP BY GROUPING SETS ((p.ugrhi, c.mes, c.ano), (c.mes, c.ano))) anual
          GROUP BY ugrhi, mes`,
        [INICIO_HISTORICO, anoAtual(), anoAvaliado],
      ),
    );
  const l = await lembrar('climatologia', `historica-por-mes:${anoAvaliado}:${await ultimaExecucao()}`, 24 * 60 * 60, ler, { esperaFalhaSeg: 60 }).catch(() => null);
  const medias = new Map<number, (number | null)[]>();
  let anos: [number, number] | null = null;
  for (const x of l?.valor ?? []) {
    const codigo = x.ugrhi ?? 0; // sem UGRHI = a linha do estado inteiro (GROUPING SETS)
    const v = medias.get(codigo) ?? Array<number | null>(12).fill(null);
    v[x.mes - 1] = Number(x.media);
    medias.set(codigo, v);
    if (codigo === 0) anos = [Math.min(anos?.[0] ?? x.ini, x.ini), Math.max(anos?.[1] ?? x.fim, x.fim)];
  }
  return { medias, anos };
}

/** Código IBGE e nome de cada município dos postos (uma grafia por município), para achar o município pelo nome. 1 dia no cache. */
export async function municipiosPorNome(): Promise<{ codIbge: number; nome: string }[]> {
  const ler = async () => {
    const r = await query<{ codIbge: number; nome: string }>('SELECT DISTINCT cod_ibge AS "codIbge", municipio AS nome FROM clima_postos WHERE cod_ibge IS NOT NULL AND municipio IS NOT NULL');
    return r.length ? r : null; // vazio não fica guardado
  };
  const l = await lembrar('climatologia', 'municipios-por-nome', 24 * 60 * 60, ler, { esperaFalhaSeg: 60 }).catch(() => null);
  return l?.valor ?? [];
}
