import 'server-only';
import { SECOES, type Secao } from '@/conteudo/sumario-paraiba';
import { auditar } from '../auditoria';
import type { Acl } from '../auth/acl';
import { SALA_PARAIBA } from '../boletins-sala/paraiba';
import { dataHoraBr } from '../boletins-sala/sumario-cantareira-regras';
import { coletarSecao, coletarTudo } from '../boletins-sala/sumario-paraiba';
import type { DadosSumario } from '../boletins-sala/sumario-paraiba-regras';
import { query, queryOne } from '../db';
import type { Origem } from '../requisicao';
import { limparEdicoes, type Edicoes, type ResumoSumario } from './sumario-cantareira';

/**
 * Sumário Executivo do Rio Paraíba do Sul na área da Sala de Situação Vale do
 * Paraíba, como o do Sistema Cantareira: cada sumário guarda os dados coletados
 * (por seção, com a hora da coleta) e, à parte, o que o operador escreveu. Os
 * dados só mudam quando o operador pede "Atualizar"; o que ele escreveu não é
 * tocado pela atualização. Só rascunho é editável.
 */

export const SALA_SUMARIO_PARAIBA = SALA_PARAIBA;
/** Quem elabora o sumário (o mesmo dos outros sumários executivos). */
export const PERMISSAO_SUMARIO_PARAIBA = 'criar_boletim';
/** Tipo de boletim em que o PDF é cadastrado e publicado no site (/boletins/paraiba-do-sul). */
export const TIPO_SUMARIO_PARAIBA = 'sumario-paraiba';

export type Sumario = ResumoSumario & { salaId: number; dados: DadosSumario; edicoes: Edicoes };

const SELECT = `SELECT s.id::int AS id, s.sala_id AS "salaId", s.referencia, s.status, s.dados, s.edicoes,
                       uc.nome AS "criadoPor", s.criado_em AS "criadoEm", ua.nome AS "atualizadoPor", s.atualizado_em AS "atualizadoEm"
                  FROM sumario_paraiba s
                  LEFT JOIN usuarios uc ON uc.id = s.criado_por
                  LEFT JOIN usuarios ua ON ua.id = s.atualizado_por`;

/** Histórico: os sumários da sala, do mais recente (pela referência) ao mais antigo. */
export function listarSumarios(salaId: number, limite = 100): Promise<ResumoSumario[]> {
  return query<ResumoSumario>(`${SELECT} WHERE s.sala_id = $1 AND s.excluido_em IS NULL ORDER BY s.referencia DESC, s.id DESC LIMIT $2`, [salaId, limite]);
}

export function obterSumario(id: number, salaId: number): Promise<Sumario | null> {
  return queryOne<Sumario>(`${SELECT} WHERE s.id = $1 AND s.sala_id = $2 AND s.excluido_em IS NULL`, [id, salaId]);
}

const autorDe = (a: Acl) => ({ id: a.usuario.id, nome: a.usuario.nome });

function registrar(a: Acl, salaId: number, acao: 'criar' | 'editar', id: number, descricao: string, origem: Origem) {
  return auditar({
    usuario: autorDe(a),
    salaId,
    modulo: 'boletins',
    acao,
    entidade: 'sumario_paraiba',
    entidadeId: id,
    descricao: `Sumário Paraíba do Sul${descricao}`,
    ip: origem.ip,
    userAgent: origem.userAgent,
  });
}

/** Cria um rascunho na referência, já com todas as seções coletadas. Devolve o id. */
export async function criarSumario(a: Acl, salaId: number, ref: number, origem: Origem): Promise<{ id?: number; erros: string[] }> {
  if (!a.pode(PERMISSAO_SUMARIO_PARAIBA, salaId)) return { erros: ['Sem permissão para elaborar o sumário.'] };
  if (ref > Date.now() + 5 * 60_000) return { erros: ['A referência não pode estar no futuro.'] };
  const dados = await coletarTudo(ref);
  const r = await queryOne<{ id: number }>(
    `INSERT INTO sumario_paraiba (sala_id, referencia, dados, criado_por, atualizado_por) VALUES ($1, to_timestamp($2 / 1000.0), $3::jsonb, $4, $4) RETURNING id::int AS id`,
    [salaId, ref, JSON.stringify(dados), a.usuario.id],
  );
  await registrar(a, salaId, 'criar', r!.id, ` de ${dataHoraBr(ref)} (rascunho)`, origem);
  return { id: r!.id, erros: [] };
}

async function rascunho(a: Acl, id: number, salaId: number): Promise<{ s?: Sumario; erro?: string }> {
  if (!a.pode(PERMISSAO_SUMARIO_PARAIBA, salaId)) return { erro: 'Sem permissão para alterar o sumário.' };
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
  const novos: DadosSumario = secao === 'todas' ? await coletarTudo(ref) : { [secao]: await coletarSecao(secao, ref) };
  await query(`UPDATE sumario_paraiba SET dados = dados || $2::jsonb, atualizado_por = $3, atualizado_em = now() WHERE id = $1`, [id, JSON.stringify(novos), a.usuario.id]);
  await registrar(a, salaId, 'editar', id, ` de ${dataHoraBr(ref)}: dados atualizados (${secao === 'todas' ? 'todas as seções' : SECOES[secao]})`, origem);
  return [];
}

/** Troca a data e hora de referência do rascunho e coleta tudo de novo nela. */
export async function alterarReferencia(a: Acl, id: number, salaId: number, ref: number, origem: Origem): Promise<string[]> {
  const { s, erro } = await rascunho(a, id, salaId);
  if (!s) return [erro!];
  if (ref > Date.now() + 5 * 60_000) return ['A referência não pode estar no futuro.'];
  const dados = await coletarTudo(ref);
  await query(`UPDATE sumario_paraiba SET referencia = to_timestamp($2 / 1000.0), dados = $3::jsonb, atualizado_por = $4, atualizado_em = now() WHERE id = $1`, [
    id,
    ref,
    JSON.stringify(dados),
    a.usuario.id,
  ]);
  await registrar(a, salaId, 'editar', id, `: referência ${dataHoraBr(s.referencia.getTime())} → ${dataHoraBr(ref)} (dados coletados de novo)`, origem);
  return [];
}

/** Grava as edições do operador: o documento manda todas de uma vez (troca as anteriores). */
export async function salvarEdicoes(a: Acl, id: number, salaId: number, entrada: unknown, origem: Origem): Promise<string[]> {
  const { s, erro } = await rascunho(a, id, salaId);
  if (!s) return [erro!];
  const edicoes = limparEdicoes(entrada);
  await query(`UPDATE sumario_paraiba SET edicoes = $2::jsonb, atualizado_por = $3, atualizado_em = now() WHERE id = $1`, [id, JSON.stringify(edicoes), a.usuario.id]);
  const n = Object.keys(edicoes).length;
  await registrar(a, salaId, 'editar', id, ` de ${dataHoraBr(s.referencia.getTime())}: alterações salvas (${n} campo${n === 1 ? '' : 's'} editado${n === 1 ? '' : 's'})`, origem);
  return [];
}
