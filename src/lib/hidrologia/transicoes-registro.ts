import { query, queryOne, transacao } from '../db';
import { erroSeguro, log } from '../log';
import type { Situacao } from './mensagem-zap';
import { situacaoRios } from './situacao-rios';
import { detectarTransicoes, GRAVIDADE, TIPOS_TRANSICAO, type EstadoPosto, type LeituraPosto, type TipoTransicao } from './transicoes';

/**
 * Notificações de mudança de estado hidrológico — banco (migração 0020).
 *
 * A identificação roda no servidor, de 3 em 3 minutos (src/instrumentation.ts),
 * esteja a página aberta ou não, e reaproveita a situação dos rios que a página
 * da Defesa Civil e a página inicial já usam (situacaoRios, no cache das
 * integrações): nenhuma consulta nova ao SIBH, e o site público não grava nada.
 * A página da Defesa Civil também passa por aqui quando atualiza a situação.
 */

/** Notificações dos últimos dias que contam como "não lidas" (as mais antigas já saíram do radar). */
export const NAO_LIDAS_DIAS = 7;

// Chave do pg_advisory_xact_lock: duas rotinas (ou duas instâncias) não comparam ao mesmo tempo.
const TRAVA = 742_015_020;

/**
 * Compara as medições com o último estado válido de cada posto e grava as
 * transições e os novos estados, numa transação. Idempotente: a mesma medição
 * de um posto nunca gera duas notificações (índice único posto + medição), e
 * medição mais antiga que a guardada não muda nada.
 */
export async function registrarTransicoes(postos: readonly LeituraPosto[]): Promise<{ estados: number; transicoes: number }> {
  if (!postos.length) return { estados: 0, transicoes: 0 };
  return transacao(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock($1)', [TRAVA]);
    const r = await c.query<{ posto_id: string; situacao: Situacao; nivel: number; medido_em: number }>(
      `SELECT posto_id, situacao, nivel::float8 AS nivel, extract(epoch FROM medido_em)::float8 AS medido_em
         FROM hidro_estado_posto WHERE posto_id = ANY($1::varchar[])`,
      [postos.map((p) => p.id)],
    );
    const anteriores = new Map<string, EstadoPosto>(r.rows.map((l) => [l.posto_id, { situacao: l.situacao, nivel: Number(l.nivel), medido_em: Number(l.medido_em) }]));
    const { estados, transicoes } = detectarTransicoes(anteriores, postos);

    let gravadas = 0;
    if (transicoes.length) {
      const col = <T,>(f: (t: (typeof transicoes)[number]) => T) => transicoes.map(f);
      const ins = await c.query(
        `INSERT INTO hidro_transicao
                (posto_id, prefixo, nome, cidade, ugrhi, estado_anterior, estado_atual, tipo,
                 nivel_anterior, nivel, cota_ref, medido_anterior_em, medido_em)
         SELECT x.posto_id, x.prefixo, x.nome, x.cidade, x.ugrhi, x.de, x.para, x.tipo,
                x.nivel_ant, x.nivel, x.cota, to_timestamp(x.t_ant), to_timestamp(x.t)
           FROM unnest($1::varchar[], $2::varchar[], $3::varchar[], $4::varchar[], $5::smallint[], $6::varchar[], $7::varchar[],
                       $8::varchar[], $9::numeric[], $10::numeric[], $11::numeric[], $12::float8[], $13::float8[])
                AS x(posto_id, prefixo, nome, cidade, ugrhi, de, para, tipo, nivel_ant, nivel, cota, t_ant, t)
         ON CONFLICT (posto_id, medido_em) DO NOTHING`,
        [
          col((t) => t.posto.id),
          col((t) => t.posto.prefixo.slice(0, 40)),
          col((t) => t.posto.nome.trim().slice(0, 200)),
          col((t) => t.posto.cidade.slice(0, 120)),
          col((t) => t.posto.ugrhi || 0),
          col((t) => t.anterior.situacao),
          col((t) => t.posto.situacao),
          col((t) => t.tipo),
          col((t) => t.anterior.nivel),
          col((t) => t.posto.nivel),
          col((t) => t.posto.cota_ref),
          col((t) => t.anterior.medido_em),
          col((t) => t.posto.medido_em),
        ],
      );
      gravadas = ins.rowCount ?? 0;
    }

    if (estados.length) {
      // a referência só anda para a frente (dado atrasado não volta o estado)
      await c.query(
        `INSERT INTO hidro_estado_posto (posto_id, situacao, nivel, medido_em)
         SELECT x.id, x.s, x.n, to_timestamp(x.t)
           FROM unnest($1::varchar[], $2::varchar[], $3::numeric[], $4::float8[]) AS x(id, s, n, t)
         ON CONFLICT (posto_id) DO UPDATE
            SET situacao = EXCLUDED.situacao, nivel = EXCLUDED.nivel, medido_em = EXCLUDED.medido_em, atualizado_em = now()
          WHERE hidro_estado_posto.medido_em < EXCLUDED.medido_em`,
        [estados.map((p) => p.id), estados.map((p) => p.situacao), estados.map((p) => p.nivel), estados.map((p) => p.medido_em)],
      );
    }
    return { estados: estados.length, transicoes: gravadas };
  });
}

// ------------------------------------------------------------------ rotina de fundo

const global_ = globalThis as { __ssapTransicoesUltima?: number; __ssapTransicoesRodando?: boolean };

/**
 * Uma passada da rotina: situação dos rios (do cache; se vencido, a mesma consulta
 * da página) → transições. Situação já processada (mesmo `gerado_em`) é pulada.
 */
export async function monitorarTransicoes(renovar = false): Promise<void> {
  if (global_.__ssapTransicoesRodando) return;
  global_.__ssapTransicoesRodando = true;
  try {
    const s = await situacaoRios(renovar);
    if (!s.postos.length || s.gerado_em === global_.__ssapTransicoesUltima) return;
    await processarSituacao(s);
  } catch (e) {
    log.warn('hidro_transicoes', { erro: erroSeguro(e) });
  } finally {
    global_.__ssapTransicoesRodando = false;
  }
}

/** Registra as transições de uma situação já obtida (a página da Defesa Civil usa ao atualizar). */
export async function processarSituacao(s: { gerado_em: number; postos: readonly LeituraPosto[] }): Promise<void> {
  if (!s.postos.length || s.gerado_em === global_.__ssapTransicoesUltima) return;
  const r = await registrarTransicoes(s.postos);
  global_.__ssapTransicoesUltima = s.gerado_em;
  if (r.transicoes) log.info('hidro_transicoes', { transicoes: r.transicoes, postos: r.estados });
}

// ------------------------------------------------------------------ consultas das telas

export type Transicao = {
  id: number;
  posto_id: string;
  prefixo: string;
  nome: string;
  cidade: string;
  ugrhi: number;
  estado_anterior: Situacao;
  estado_atual: Situacao;
  tipo: TipoTransicao;
  nivel_anterior: number;
  nivel: number;
  cota_ref: number | null;
  medido_anterior_em: Date;
  medido_em: Date;
  criado_em: Date;
  lida: boolean;
};

const COLUNAS = `t.id::int AS id, t.posto_id, t.prefixo, t.nome, t.cidade, t.ugrhi, t.estado_anterior, t.estado_atual, t.tipo,
       t.nivel_anterior::float8 AS nivel_anterior, t.nivel::float8 AS nivel, t.cota_ref::float8 AS cota_ref,
       t.medido_anterior_em, t.medido_em, t.criado_em, (l.transicao_id IS NOT NULL) AS lida`;

/** As notificações mais recentes (para o card) e quantas não lidas o usuário tem. */
export async function resumoNotificacoes(usuarioId: number, limite = 8): Promise<{ itens: Transicao[]; naoLidas: number }> {
  const [itens, n] = await Promise.all([
    query<Transicao>(
      `SELECT ${COLUNAS}
         FROM hidro_transicao t
         LEFT JOIN hidro_transicao_lida l ON l.transicao_id = t.id AND l.usuario_id = $1
        ORDER BY t.medido_em DESC, t.id DESC
        LIMIT $2`,
      [usuarioId, limite],
    ),
    queryOne<{ n: number }>(
      `SELECT count(*)::int AS n
         FROM hidro_transicao t
        WHERE t.medido_em >= now() - make_interval(days => $2)
          AND NOT EXISTS (SELECT 1 FROM hidro_transicao_lida l WHERE l.transicao_id = t.id AND l.usuario_id = $1)`,
      [usuarioId, NAO_LIDAS_DIAS],
    ),
  ]);
  return { itens, naoLidas: n?.n ?? 0 };
}

export type FiltrosTransicao = {
  de: string; // AAAA-MM-DD (dia de São Paulo)
  ate: string;
  municipio: string;
  ugrhi: number;
  posto: string; // prefixo ou parte do nome
  estado: Situacao | '';
  tipo: TipoTransicao | '';
  naoLidas: boolean;
};

const DIA = /^\d{4}-\d{2}-\d{2}$/;

/** Normaliza os filtros vindos da URL (valores fora da lista viram "sem filtro"). */
export function lerFiltros(sp: Record<string, string | string[] | undefined>): FiltrosTransicao {
  const um = (k: string) => {
    const v = sp[k];
    return ((Array.isArray(v) ? v[0] : v) ?? '').trim();
  };
  const estado = um('estado');
  const tipo = um('tipo');
  const ugrhi = Number(um('ugrhi'));
  return {
    de: DIA.test(um('de')) ? um('de') : '',
    ate: DIA.test(um('ate')) ? um('ate') : '',
    municipio: um('municipio').slice(0, 120),
    ugrhi: Number.isInteger(ugrhi) && ugrhi > 0 && ugrhi <= 22 ? ugrhi : 0,
    posto: um('posto').slice(0, 80),
    estado: estado in GRAVIDADE ? (estado as Situacao) : '',
    tipo: tipo in TIPOS_TRANSICAO ? (tipo as TipoTransicao) : '',
    naoLidas: um('nao_lidas') === '1',
  };
}

/** Histórico completo, com filtros e paginação, do mais recente para o mais antigo. */
export async function listarTransicoes(usuarioId: number, f: FiltrosTransicao, pagina: number, porPagina: number): Promise<{ itens: Transicao[]; total: number }> {
  const params: unknown[] = [usuarioId];
  const onde: string[] = [];
  const p = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };
  if (f.de) onde.push(`t.medido_em >= (${p(f.de)}::date)::timestamp AT TIME ZONE 'America/Sao_Paulo'`);
  if (f.ate) onde.push(`t.medido_em < (${p(f.ate)}::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo'`);
  if (f.municipio) onde.push(`t.cidade = ${p(f.municipio)}`);
  if (f.ugrhi) onde.push(`t.ugrhi = ${p(f.ugrhi)}`);
  if (f.posto) {
    const termo = p(`%${f.posto.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    onde.push(`(t.prefixo ILIKE ${termo} OR t.nome ILIKE ${termo})`);
  }
  if (f.estado) {
    const e = p(f.estado);
    onde.push(`(t.estado_anterior = ${e} OR t.estado_atual = ${e})`);
  }
  if (f.tipo) onde.push(`t.tipo = ${p(f.tipo)}`);
  if (f.naoLidas) onde.push('l.transicao_id IS NULL');
  const where = onde.length ? `WHERE ${onde.join(' AND ')}` : '';
  const base = `FROM hidro_transicao t LEFT JOIN hidro_transicao_lida l ON l.transicao_id = t.id AND l.usuario_id = $1 ${where}`;
  const total = queryOne<{ n: number }>(`SELECT count(*)::int AS n ${base}`, [...params]);
  const itens = query<Transicao>(`SELECT ${COLUNAS} ${base} ORDER BY t.medido_em DESC, t.id DESC LIMIT ${p(porPagina)} OFFSET ${p((pagina - 1) * porPagina)}`, params);
  return { itens: await itens, total: (await total)?.n ?? 0 };
}

/** Municípios e postos que já tiveram transição (opções dos filtros). */
export async function opcoesFiltroTransicoes(): Promise<{ municipios: string[]; postos: { prefixo: string; nome: string }[] }> {
  const [m, p] = await Promise.all([
    query<{ cidade: string }>(`SELECT DISTINCT cidade FROM hidro_transicao WHERE cidade <> '' ORDER BY cidade`),
    query<{ prefixo: string; nome: string }>(`SELECT DISTINCT ON (prefixo) prefixo, nome FROM hidro_transicao ORDER BY prefixo, medido_em DESC`),
  ]);
  return { municipios: m.map((x) => x.cidade), postos: p };
}

/** Marca notificações como lidas pelo usuário (ids inexistentes são ignorados). */
export async function marcarLidas(usuarioId: number, ids: number[]): Promise<void> {
  const validos = [...new Set(ids.filter((i) => Number.isSafeInteger(i) && i > 0))].slice(0, 500);
  if (!validos.length) return;
  await query(
    `INSERT INTO hidro_transicao_lida (usuario_id, transicao_id)
     SELECT $1, t.id FROM hidro_transicao t WHERE t.id = ANY($2::bigint[])
     ON CONFLICT DO NOTHING`,
    [usuarioId, validos],
  );
}

/** Marca como lidas todas as notificações que contam como não lidas (últimos NAO_LIDAS_DIAS dias). */
export async function marcarTodasLidas(usuarioId: number): Promise<void> {
  await query(
    `INSERT INTO hidro_transicao_lida (usuario_id, transicao_id)
     SELECT $1, t.id FROM hidro_transicao t
      WHERE t.medido_em >= now() - make_interval(days => $2)
     ON CONFLICT DO NOTHING`,
    [usuarioId, NAO_LIDAS_DIAS],
  );
}

// ------------------------------------------------------------------ site público

export type TransicaoPublica = Omit<Transicao, 'lida' | 'criado_em'>;
/** As mais recentes do período e quantas houve nele (todas, não só as listadas). */
export type TransicoesRecentes = { itens: TransicaoPublica[]; total: number; agravamentos: number; recuos: number };
type MemoPublico = { em: number; chave: string; valor: Promise<TransicoesRecentes> };
const memoPublico = globalThis as { __ssapTransicoesRecentes?: MemoPublico };
const MEMO_PUBLICO_MS = 60_000;

/**
 * Mudanças de estado das últimas `horas` para a página inicial: as `limite` mais
 * recentes e os totais do período (agravamentos e recuos), para o cartão e a lista
 * do "Chuva Agora". Só leitura, com uma consulta pelo índice da data da medição, guardada
 * 1 minuto em memória: o site público não pesa no banco nem consulta o SIBH.
 * Sem o banco, devolve tudo vazio (a página segue).
 */
export function transicoesRecentes(horas = 24, limite = 5): Promise<TransicoesRecentes> {
  const chave = `${horas}:${limite}`;
  const m = memoPublico.__ssapTransicoesRecentes;
  if (m && m.chave === chave && Date.now() - m.em < MEMO_PUBLICO_MS) return m.valor;
  const valor = query<TransicaoPublica & { total: number; agravamentos: number }>(
    `SELECT count(*) OVER ()::int AS total, (count(*) FILTER (WHERE t.tipo = 'agravamento') OVER ())::int AS agravamentos,
            t.id::int AS id, t.posto_id, t.prefixo, t.nome, t.cidade, t.ugrhi, t.estado_anterior, t.estado_atual, t.tipo,
            t.nivel_anterior::float8 AS nivel_anterior, t.nivel::float8 AS nivel, t.cota_ref::float8 AS cota_ref,
            t.medido_anterior_em, t.medido_em
       FROM hidro_transicao t
      WHERE t.medido_em >= now() - make_interval(hours => $1)
      ORDER BY t.medido_em DESC, t.id DESC
      LIMIT $2`,
    [horas, limite],
  )
    .then((linhas): TransicoesRecentes => {
      const total = linhas[0]?.total ?? 0;
      const agravamentos = linhas[0]?.agravamentos ?? 0;
      return { itens: linhas.map(({ total: _t, agravamentos: _a, ...t }) => t), total, agravamentos, recuos: total - agravamentos };
    })
    .catch((e): TransicoesRecentes => {
      log.warn('hidro_transicoes_publico', { erro: erroSeguro(e) });
      memoPublico.__ssapTransicoesRecentes = undefined; // tenta de novo na próxima visita
      return { itens: [], total: 0, agravamentos: 0, recuos: 0 };
    });
  memoPublico.__ssapTransicoesRecentes = { em: Date.now(), chave, valor };
  return valor;
}
