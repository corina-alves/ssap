'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ehPeriodoCheia, ehSecao, PAE_PADRAO, ROTULO_PERIODO_CHEIA } from '@/conteudo/sumario-cantareira';
import type { EstadoAdmin } from '@/lib/admin/estado';
import {
  alterarReferencia,
  atualizarSecoes,
  criarSumario,
  PERMISSAO_SUMARIO_CANTAREIRA,
  SALA_SUMARIO_CANTAREIRA,
  salvarEdicoes,
  verDiagramaEm,
  salvarPostos,
  salvarReferenciasPae,
} from '@/lib/acesso/sumario-cantareira';
import { acl, exigirSala } from '@/lib/auth/acl';
import { lerReferencia } from '@/lib/boletins-sala/sumario-cantareira-regras';
import { origemRequisicao } from '@/lib/requisicao';

const BASE = '/acesso/sumario_cantareira';

async function contexto() {
  const a = await acl();
  const sala = await exigirSala(SALA_SUMARIO_CANTAREIRA, PERMISSAO_SUMARIO_CANTAREIRA);
  return { a, sala, origem: await origemRequisicao() };
}

const resposta = (erros: string[], mensagem: string, caminho: string): EstadoAdmin => {
  if (!erros.length) revalidatePath(caminho);
  return {
    erros,
    mensagem: erros.length ? undefined : mensagem,
    versao: Date.now(),
  };
};

const idDe = (f: FormData) => Number(f.get('id')) || 0;

/** Novo sumário na data e hora escolhidas: coleta tudo e abre o rascunho. */
export async function novoSumarioAcao(_: EstadoAdmin, f: FormData): Promise<EstadoAdmin> {
  const { a, sala, origem } = await contexto();
  const ref = lerReferencia(String(f.get('referencia') ?? ''));
  if (ref === null)
    return {
      erros: ['Informe a data e a hora de referência.'],
      versao: Date.now(),
    };
  const r = await criarSumario(a, sala.id, ref, origem);
  if (!r.id) return { erros: r.erros, versao: Date.now() };
  revalidatePath(BASE);
  redirect(`${BASE}/${r.id}`);
}

/** Resposta das ações chamadas pelo editor do documento. */
export type Resultado = { erros: string[]; mensagem?: string };
const fim = (erros: string[], mensagem: string, id: number): Resultado => {
  if (!erros.length) revalidatePath(`${BASE}/${id}`);
  return { erros, mensagem: erros.length ? undefined : mensagem };
};

/** Atualizar dados das APIs: uma seção (<chave>) ou todas ('todas'). O que o operador editou fica. */
export async function atualizarAcao(id: number, secao: string): Promise<Resultado> {
  const { a, sala, origem } = await contexto();
  if (secao !== 'todas' && !ehSecao(secao)) return { erros: ['Seção desconhecida.'] };
  return fim(await atualizarSecoes(a, Number(id) || 0, sala.id, secao, origem), 'Dados atualizados.', id);
}

export async function referenciaAcao(id: number, referencia: string): Promise<Resultado> {
  const { a, sala, origem } = await contexto();
  const ref = lerReferencia(String(referencia ?? ''));
  if (ref === null) return { erros: ['Informe a data e a hora de referência.'] };
  return fim(await alterarReferencia(a, Number(id) || 0, sala.id, ref, origem), 'Referência trocada; dados buscados de novo.', id);
}

/** Diagrama unifilar na situação de outra data e hora ("Ver situação em", campo datetime-local em Brasília). */
export async function diagramaAcao(id: number, instante: string): Promise<Resultado> {
  const { a, sala, origem } = await contexto();
  const t = lerReferencia(String(instante ?? ''));
  if (t === null) return { erros: ['Informe a data e a hora.'] };
  return fim(await verDiagramaEm(a, Number(id) || 0, sala.id, t, origem), 'Diagrama atualizado.', id);
}

/** Todas as edições do documento de uma vez (chave → texto). */
export async function salvarEdicoesAcao(id: number, edicoes: Record<string, string>): Promise<Resultado> {
  const { a, sala, origem } = await contexto();
  return fim(await salvarEdicoes(a, Number(id) || 0, sala.id, edicoes, origem), 'Alterações salvas.', id);
}

/** Lista de postos a jusante: pares rio_<n> / posto_<n>. */
export async function postosAcao(_: EstadoAdmin, f: FormData): Promise<EstadoAdmin> {
  const { a, sala, origem } = await contexto();
  const id = idDe(f);
  const linhas = [...f.keys()]
    .filter((k) => k.startsWith('posto_'))
    .map((k) => k.slice(6))
    .map((n) => ({
      rio: String(f.get(`rio_${n}`) ?? ''),
      id: Number(f.get(`posto_${n}`)) || 0,
      nome: String(f.get(`local_${n}`) ?? ''),
    }));
  const erros = await salvarPostos(a, sala.id, linhas, origem);
  // com a lista nova, a seção dos postos do rascunho aberto já sai com ela
  if (!erros.length && id) erros.push(...(await atualizarSecoes(a, id, sala.id, 'postos', origem)));
  return resposta(erros, 'Postos salvos e seção atualizada.', id ? `${BASE}/${id}` : BASE);
}

/** "68,6" → 68.6; vazio → null; texto que não é número → NaN (recusado ao salvar). */
function numeroCampo(f: FormData, k: string): number | null {
  const t = String(f.get(k) ?? '')
    .trim()
    .replace(/\s*(%|m)$/i, '')
    .replace(',', '.');
  return t ? Number(t) : null;
}

/** Referências de cheia do período (campo periodo): meta_<local> e alvo_<local> (cota de cheia) de cada barragem. */
export async function paeAcao(_: EstadoAdmin, f: FormData): Promise<EstadoAdmin> {
  const { a, sala, origem } = await contexto();
  const id = idDe(f);
  const periodo = f.get('periodo');
  if (!ehPeriodoCheia(periodo)) return resposta(['Período das referências inválido.'], '', id ? `${BASE}/${id}` : BASE);
  const linhas = PAE_PADRAO.map((p) => ({
    space: p.space,
    meta: numeroCampo(f, `meta_${p.space}`),
    cotaAlvo: numeroCampo(f, `alvo_${p.space}`),
  }));
  const erros = await salvarReferenciasPae(a, sala.id, periodo, linhas, origem);
  // o rascunho aberto já sai com as referências novas
  if (!erros.length && id) erros.push(...(await atualizarSecoes(a, id, sala.id, 'pae', origem)));
  return resposta(erros, `Referências de cheia de ${ROTULO_PERIODO_CHEIA[periodo]} salvas e tabela atualizada.`, id ? `${BASE}/${id}` : BASE);
}
