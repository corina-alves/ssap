import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
// o diagrama usa os estilos do painel (classes un-*) e o fundo branco do sumário do Cantareira (sc-unifilar)
import '@/styles/acesso/painel-interativo.css';
import '@/styles/acesso/sumario-cantareira.css';
import { podeSumario, SUMARIOS } from '@/lib/acesso/sumarios-cheias';
import { auditar } from '@/lib/auditoria';
import { acl } from '@/lib/auth/acl';
import { DiagramaAltoTieteSumario } from './diagrama';

export const metadata: Metadata = { title: 'Diagrama da Bacia do Alto Tietê — Sumário Executivo' };

/**
 * Diagrama da Bacia do Alto Tietê do Sumário Executivo de Cheias do
 * Tietê–Pinheiros: abre num quadro do HTML do sumário (mesma pasta), no
 * instante ?ref= (ms; a Referência 2 do sumário). Mesmo login e permissão do
 * sumário. Só leitura e monitoramento.
 */
export default async function DiagramaAltoTiete({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const a = await acl(); // login primeiro (redireciona para /acesso/login)
  if (!(await podeSumario(a, SUMARIOS.tiete_pinheiros.salas))) {
    await auditar({ modulo: 'seguranca', acao: 'acesso_negado', descricao: 'Diagrama do sumário tiete_pinheiros sem permissão', usuario: a.usuario });
    redirect('/acesso/sem-acesso');
  }
  const ref = Number((await searchParams).ref);
  const agora = Date.now();
  return <DiagramaAltoTieteSumario instanteMs={Number.isFinite(ref) && ref > 0 ? Math.min(ref, agora) : agora} />;
}
