'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ehSecao } from '@/conteudo/sumario-paraiba';
import type { EstadoAdmin } from '@/lib/admin/estado';
import { alterarReferencia, atualizarSecoes, criarSumario, PERMISSAO_SUMARIO_PARAIBA, SALA_SUMARIO_PARAIBA, salvarEdicoes } from '@/lib/acesso/sumario-paraiba';
import { acl, exigirSala } from '@/lib/auth/acl';
import { lerReferencia } from '@/lib/boletins-sala/sumario-cantareira-regras';
import { origemRequisicao } from '@/lib/requisicao';

const BASE = '/acesso/sumario_paraiba';

async function contexto() {
  const a = await acl();
  const sala = await exigirSala(SALA_SUMARIO_PARAIBA, PERMISSAO_SUMARIO_PARAIBA);
  return { a, sala, origem: await origemRequisicao() };
}

/** Novo sumário na data e hora escolhidas: coleta tudo e abre o rascunho. */
export async function novoSumarioAcao(_: EstadoAdmin, f: FormData): Promise<EstadoAdmin> {
  const { a, sala, origem } = await contexto();
  const ref = lerReferencia(String(f.get('referencia') ?? ''));
  if (ref === null) return { erros: ['Informe a data e a hora de referência.'], versao: Date.now() };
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

/** Todas as edições do documento de uma vez (chave → texto). */
export async function salvarEdicoesAcao(id: number, edicoes: Record<string, string>): Promise<Resultado> {
  const { a, sala, origem } = await contexto();
  return fim(await salvarEdicoes(a, Number(id) || 0, sala.id, edicoes, origem), 'Alterações salvas.', id);
}
