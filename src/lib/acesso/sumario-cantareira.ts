import 'server-only';
import { DIAGRAMA_PIRACICABA } from '@/conteudo/diagrama-piracicaba';
import { ehPostoSibh } from '@/conteudo/diagramas-unifilares';
import {
  CHAVE_PAE_CHEIA,
  CHAVE_POSTOS,
  MAX_POSTOS,
  periodoCheiaEm,
  POSTOS_JUSANTE_EXTRAS,
  POSTOS_JUSANTE_PADRAO,
  REFERENCIAS_CHEIA,
  ROTULO_PERIODO_CHEIA,
  SECOES,
  type PeriodoCheia,
  type PostoJusante,
  type ReferenciaPae,
  type Secao,
} from '@/conteudo/sumario-cantareira';
import { auditar } from '../auditoria';
import type { Acl } from '../auth/acl';
import { coletarDiagrama, coletarSecao, coletarTudo, type ContextoColeta } from '../boletins-sala/sumario-cantareira';
import { dataHoraBr, type DadosSumario } from '../boletins-sala/sumario-cantareira-regras';
import { query, queryOne } from '../db';
import type { Origem } from '../requisicao';

/**
 * Sumário Executivo do Sistema Cantareira (operação de controle de cheias) na
 * área da Sala Alfredo Pisani: cada sumário guarda os dados coletados (por
 * seção, com a hora da coleta) e, à parte, o que o operador escreveu. Os dados
 * só mudam quando o operador pede "Atualizar"; o que ele escreveu não é tocado
 * pela atualização. Só rascunho é editável.
 */

export const SALA_SUMARIO_CANTAREIRA = 'alfredo-pisani';
/** Quem elabora o sumário (o mesmo dos outros sumários executivos). */
export const PERMISSAO_SUMARIO_CANTAREIRA = 'criar_boletim';
/** Tipo de boletim em que o PDF é cadastrado e publicado no site (/boletins/cantareira). */
export const TIPO_SUMARIO_CANTAREIRA = 'sumario-cantareira';

/**
 * O que o operador mudou no documento, por célula ou bloco de texto (chave →
 * texto). Tudo no documento é editável, mesmo o que vem das APIs: a célula sem
 * edição mostra o valor coletado; com edição, o texto do operador, que a
 * atualização das APIs não troca.
 */
export type Edicoes = Record<string, string>;
const RE_CHAVE = /^[a-z0-9][a-z0-9_:.-]{0,79}$/;
const MAX_EDICOES = 600;
const MAX_TEXTO = 4000;

/** Só chaves e textos válidos (o que chegar fora disso é ignorado). */
export function limparEdicoes(entrada: unknown): Edicoes {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) return {};
  const saida: Edicoes = {};
  for (const [k, v] of Object.entries(entrada as Record<string, unknown>)) {
    if (Object.keys(saida).length >= MAX_EDICOES) break;
    if (!RE_CHAVE.test(k) || typeof v !== 'string') continue;
    const t = v.replace(/\r\n?/g, '\n').slice(0, MAX_TEXTO);
    if (t.trim()) saida[k] = t;
  }
  return saida;
}

export type ResumoSumario = {
  id: number;
  referencia: Date;
  status: string;
  criadoPor: string | null;
  criadoEm: Date;
  atualizadoPor: string | null;
  atualizadoEm: Date;
};
export type Sumario = ResumoSumario & {
  salaId: number;
  dados: DadosSumario;
  edicoes: Edicoes;
};

type Autor = { id: number; nome: string };

const SELECT = `SELECT s.id::int AS id, s.sala_id AS "salaId", s.referencia, s.status, s.dados, s.edicoes,
                       uc.nome AS "criadoPor", s.criado_em AS "criadoEm", ua.nome AS "atualizadoPor", s.atualizado_em AS "atualizadoEm"
                  FROM sumario_cantareira s
                  LEFT JOIN usuarios uc ON uc.id = s.criado_por
                  LEFT JOIN usuarios ua ON ua.id = s.atualizado_por`;

/** Histórico: os sumários da sala, do mais recente (pela referência) ao mais antigo. */
export function listarSumarios(salaId: number, limite = 100): Promise<ResumoSumario[]> {
  return query<ResumoSumario>(`${SELECT} WHERE s.sala_id = $1 AND s.excluido_em IS NULL ORDER BY s.referencia DESC, s.id DESC LIMIT $2`, [salaId, limite]);
}

export function obterSumario(id: number, salaId: number): Promise<Sumario | null> {
  return queryOne<Sumario>(`${SELECT} WHERE s.id = $1 AND s.sala_id = $2 AND s.excluido_em IS NULL`, [id, salaId]);
}

// ---------------------------------------------------------------- postos a jusante (configuração)

/** Postos do SIBH que podem entrar na tabela a jusante: os do diagrama da Bacia do Piracicaba e os extras (Juqueri). */
export const POSTOS_DISPONIVEIS: PostoJusante[] = [
  ...DIAGRAMA_PIRACICABA.nos.filter(ehPostoSibh).map((n) => ({
    rio: '',
    id: n.sibh.id,
    prefixo: n.prefixo ?? '',
    nome: n.nome,
  })),
  ...POSTOS_JUSANTE_EXTRAS.map((p) => ({ ...p, rio: '' })),
];

/** A lista configurada (ou a padrão, do modelo). */
export async function postosConfigurados(): Promise<PostoJusante[]> {
  const r = await queryOne<{ valor: unknown }>('SELECT valor FROM configuracoes WHERE chave = $1', [CHAVE_POSTOS]).catch(() => null);
  const lista = Array.isArray(r?.valor) ? (r.valor as PostoJusante[]).filter((p) => p && Number.isInteger(p.id) && typeof p.rio === 'string') : [];
  return lista.length ? lista : POSTOS_JUSANTE_PADRAO;
}

/** Grava a lista de postos a jusante (vale para os próximos sumários e para "Atualizar"). */
export async function salvarPostos(a: Acl, salaId: number, linhas: { rio: string; id: number; nome?: string }[], origem: Origem): Promise<string[]> {
  if (!a.pode(PERMISSAO_SUMARIO_CANTAREIRA, salaId)) return ['Sem permissão para alterar o sumário.'];
  const lista: PostoJusante[] = [];
  for (const l of linhas) {
    const p = POSTOS_DISPONIVEIS.find((x) => x.id === l.id);
    const rio = l.rio.trim().slice(0, 60);
    if (!p || !rio) continue;
    // local como aparece no documento (vazio: o nome do posto no diagrama)
    lista.push({ ...p, rio, nome: l.nome?.trim().slice(0, 80) || p.nome });
  }
  if (!lista.length) return ['Escolha pelo menos um posto, com o nome do rio.'];
  if (lista.length > MAX_POSTOS) return [`No máximo ${MAX_POSTOS} postos.`];
  await query(
    `INSERT INTO configuracoes (chave, valor, atualizado_por) VALUES ($1, $2::jsonb, $3)
     ON CONFLICT (chave) DO UPDATE SET valor_anterior = configuracoes.valor, valor = EXCLUDED.valor, atualizado_em = now(), atualizado_por = EXCLUDED.atualizado_por`,
    [CHAVE_POSTOS, JSON.stringify(lista), a.usuario.id],
  );
  await auditar({
    usuario: autorDe(a),
    salaId,
    modulo: 'boletins',
    acao: 'configurar',
    entidade: 'sumario_cantareira',
    descricao: `Sumário Cantareira: postos a jusante (${lista.map((p) => p.prefixo).join(', ')})`,
    ip: origem.ip,
    userAgent: origem.userAgent,
  });
  return [];
}

// ---------------------------------------------------------------- referências do PAE

const numeroOuNulo = (x: unknown, min: number, max: number) => (typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : null);

/** O que o operador gravou para cada período (CHAVE_PAE_CHEIA); sem nada, {}. */
async function referenciasGravadas(): Promise<Partial<Record<PeriodoCheia, Partial<ReferenciaPae>[]>>> {
  const r = await queryOne<{ valor: unknown }>('SELECT valor FROM configuracoes WHERE chave = $1', [CHAVE_PAE_CHEIA]).catch(() => null);
  return r?.valor && typeof r.valor === 'object' && !Array.isArray(r.valor) ? (r.valor as Partial<Record<PeriodoCheia, Partial<ReferenciaPae>[]>>) : {};
}

/**
 * As referências de cheia do período (dez–mai ou jun–nov): as da Sala (REFERENCIAS_CHEIA), com o que o operador
 * mudou naquele período. Sempre as barragens de PAE_PADRAO, nessa ordem. A configuração antiga (sumario-cantareira.pae, de uma
 * cota-alvo por barragem) não vale mais.
 */
export async function referenciasPae(periodo: PeriodoCheia): Promise<ReferenciaPae[]> {
  const gravadas = (await referenciasGravadas())[periodo];
  const base = REFERENCIAS_CHEIA[periodo];
  if (!Array.isArray(gravadas) || !gravadas.length) return base;
  return base.map((p) => {
    const g = gravadas.find((x) => x && x.space === p.space);
    return g ? { ...p, meta: numeroOuNulo(g.meta, 0, 100), cotaAlvo: numeroOuNulo(g.cotaAlvo, 0, 2000) } : p;
  });
}

/** Grava as referências de cheia de um período (valem para os próximos sumários do período e para "Atualizar"). */
export async function salvarReferenciasPae(
  a: Acl,
  salaId: number,
  periodo: PeriodoCheia,
  linhas: {
    space: number;
    meta: number | null;
    cotaAlvo: number | null;
  }[],
  origem: Origem,
): Promise<string[]> {
  if (!a.pode(PERMISSAO_SUMARIO_CANTAREIRA, salaId)) return ['Sem permissão para alterar o sumário.'];
  const erros: string[] = [];
  const lista: ReferenciaPae[] = REFERENCIAS_CHEIA[periodo].map((p) => {
    const l = linhas.find((x) => x.space === p.space);
    if (!l) return p;
    if (l.meta !== null && numeroOuNulo(l.meta, 0, 100) === null) erros.push(`${p.nome}: meta de armazenamento entre 0 e 100%.`);
    if (l.cotaAlvo !== null && numeroOuNulo(l.cotaAlvo, 0, 2000) === null) erros.push(`${p.nome}: cota de cheia inválida.`);
    return {
      ...p,
      meta: numeroOuNulo(l.meta, 0, 100),
      cotaAlvo: numeroOuNulo(l.cotaAlvo, 0, 2000),
    };
  });
  if (erros.length) return erros;
  // o outro período fica como estava
  const valor = { ...(await referenciasGravadas()), [periodo]: lista };
  await query(
    `INSERT INTO configuracoes (chave, valor, atualizado_por) VALUES ($1, $2::jsonb, $3)
     ON CONFLICT (chave) DO UPDATE SET valor_anterior = configuracoes.valor, valor = EXCLUDED.valor, atualizado_em = now(), atualizado_por = EXCLUDED.atualizado_por`,
    [CHAVE_PAE_CHEIA, JSON.stringify(valor), a.usuario.id],
  );
  const resumo = lista.map((p) => `${p.nome}: meta ${p.meta ?? '—'}%, cota de cheia ${p.cotaAlvo ?? '—'} m`).join('; ');
  await auditar({
    usuario: autorDe(a),
    salaId,
    modulo: 'boletins',
    acao: 'configurar',
    entidade: 'sumario_cantareira',
    descricao: `Sumário Cantareira: referências de cheia de ${ROTULO_PERIODO_CHEIA[periodo]} (${resumo})`,
    ip: origem.ip,
    userAgent: origem.userAgent,
  });
  return [];
}

/** O que a coleta precisa da configuração: os postos e as referências de cheia do período da referência. */
const contextoColeta = async (ref: number): Promise<ContextoColeta> => {
  const periodo = periodoCheiaEm(ref);
  const [postos, pae] = await Promise.all([postosConfigurados(), referenciasPae(periodo)]);
  return { postos, pae, periodo };
};

// ---------------------------------------------------------------- sumário

const autorDe = (a: Acl): Autor => ({ id: a.usuario.id, nome: a.usuario.nome });

/** Cria um rascunho na referência, já com todas as seções coletadas. Devolve o id. */
export async function criarSumario(a: Acl, salaId: number, ref: number, origem: Origem): Promise<{ id?: number; erros: string[] }> {
  if (!a.pode(PERMISSAO_SUMARIO_CANTAREIRA, salaId)) return { erros: ['Sem permissão para elaborar o sumário.'] };
  if (ref > Date.now() + 5 * 60_000) return { erros: ['A referência não pode estar no futuro.'] };
  const dados = await coletarTudo(ref, await contextoColeta(ref));
  const r = await queryOne<{ id: number }>(
    `INSERT INTO sumario_cantareira (sala_id, referencia, dados, criado_por, atualizado_por) VALUES ($1, to_timestamp($2 / 1000.0), $3::jsonb, $4, $4) RETURNING id::int AS id`,
    [salaId, ref, JSON.stringify(dados), a.usuario.id],
  );
  await auditar({
    usuario: autorDe(a),
    salaId,
    modulo: 'boletins',
    acao: 'criar',
    entidade: 'sumario_cantareira',
    entidadeId: r!.id,
    descricao: `Sumário Cantareira de ${dataHoraBr(ref)} (rascunho)`,
    ip: origem.ip,
    userAgent: origem.userAgent,
  });
  return { id: r!.id, erros: [] };
}

async function rascunho(a: Acl, id: number, salaId: number): Promise<{ s?: Sumario; erro?: string }> {
  if (!a.pode(PERMISSAO_SUMARIO_CANTAREIRA, salaId)) return { erro: 'Sem permissão para alterar o sumário.' };
  const s = await obterSumario(id, salaId);
  if (!s) return { erro: 'Sumário não encontrado.' };
  if (s.status !== 'rascunho') return { erro: 'Só o rascunho pode ser alterado.' };
  return { s };
}

/** Coleta de novo uma seção (ou todas), sem mexer no que o operador escreveu. */
export async function atualizarSecoes(a: Acl, id: number, salaId: number, secao: Secao | 'todas', origem: Origem): Promise<string[]> {
  const { s, erro } = await rascunho(a, id, salaId);
  if (!s) return [erro!];
  const ref = s.referencia.getTime();
  const ctx = await contextoColeta(ref);
  const novos: DadosSumario = secao === 'todas' ? await coletarTudo(ref, ctx) : { [secao]: await coletarSecao(secao, ref, ctx) };
  await query(`UPDATE sumario_cantareira SET dados = dados || $2::jsonb, atualizado_por = $3, atualizado_em = now() WHERE id = $1`, [id, JSON.stringify(novos), a.usuario.id]);
  await auditar({
    usuario: autorDe(a),
    salaId,
    modulo: 'boletins',
    acao: 'editar',
    entidade: 'sumario_cantareira',
    entidadeId: id,
    descricao: `Sumário Cantareira de ${dataHoraBr(ref)}: dados atualizados (${secao === 'todas' ? 'todas as seções' : SECOES[secao]})`,
    ip: origem.ip,
    userAgent: origem.userAgent,
  });
  return [];
}

/** Troca a data e hora de referência do rascunho e coleta tudo de novo nela. */
export async function alterarReferencia(a: Acl, id: number, salaId: number, ref: number, origem: Origem): Promise<string[]> {
  const { s, erro } = await rascunho(a, id, salaId);
  if (!s) return [erro!];
  if (ref > Date.now() + 5 * 60_000) return ['A referência não pode estar no futuro.'];
  const dados = await coletarTudo(ref, await contextoColeta(ref));
  await query(`UPDATE sumario_cantareira SET referencia = to_timestamp($2 / 1000.0), dados = $3::jsonb, atualizado_por = $4, atualizado_em = now() WHERE id = $1`, [
    id,
    ref,
    JSON.stringify(dados),
    a.usuario.id,
  ]);
  await auditar({
    usuario: autorDe(a),
    salaId,
    modulo: 'boletins',
    acao: 'editar',
    entidade: 'sumario_cantareira',
    entidadeId: id,
    descricao: `Sumário Cantareira: referência ${dataHoraBr(s.referencia.getTime())} → ${dataHoraBr(ref)} (dados coletados de novo)`,
    ip: origem.ip,
    userAgent: origem.userAgent,
  });
  return [];
}

/** O diagrama do rascunho na situação de outro instante ("Ver situação em"); o resto do sumário fica como está. */
export async function verDiagramaEm(a: Acl, id: number, salaId: number, instante: number, origem: Origem): Promise<string[]> {
  const { s, erro } = await rascunho(a, id, salaId);
  if (!s) return [erro!];
  if (instante > Date.now() + 5 * 60_000) return ['A data e a hora não podem estar no futuro.'];
  const diagrama = await coletarDiagrama(instante);
  await query(`UPDATE sumario_cantareira SET dados = dados || $2::jsonb, atualizado_por = $3, atualizado_em = now() WHERE id = $1`, [
    id,
    JSON.stringify({ diagrama }),
    a.usuario.id,
  ]);
  await auditar({
    usuario: autorDe(a),
    salaId,
    modulo: 'boletins',
    acao: 'editar',
    entidade: 'sumario_cantareira',
    entidadeId: id,
    descricao: `Sumário Cantareira de ${dataHoraBr(s.referencia.getTime())}: diagrama unifilar na situação de ${dataHoraBr(instante)}`,
    ip: origem.ip,
    userAgent: origem.userAgent,
  });
  return [];
}

/** Grava as edições do operador: o documento manda todas de uma vez (troca as anteriores). */
export async function salvarEdicoes(a: Acl, id: number, salaId: number, entrada: unknown, origem: Origem): Promise<string[]> {
  const { s, erro } = await rascunho(a, id, salaId);
  if (!s) return [erro!];
  const edicoes = limparEdicoes(entrada);
  await query(`UPDATE sumario_cantareira SET edicoes = $2::jsonb, atualizado_por = $3, atualizado_em = now() WHERE id = $1`, [id, JSON.stringify(edicoes), a.usuario.id]);
  const n = Object.keys(edicoes).length;
  await auditar({
    usuario: autorDe(a),
    salaId,
    modulo: 'boletins',
    acao: 'editar',
    entidade: 'sumario_cantareira',
    entidadeId: id,
    descricao: `Sumário Cantareira de ${dataHoraBr(s.referencia.getTime())}: alterações salvas (${n} campo${n === 1 ? '' : 's'} editado${n === 1 ? '' : 's'})`,
    ip: origem.ip,
    userAgent: origem.userAgent,
  });
  return [];
}
