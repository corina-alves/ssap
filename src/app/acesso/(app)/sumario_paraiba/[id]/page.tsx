import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
// o diagrama unifilar usa os estilos do painel (classes un-*); o visual dos sumários executivos (classes sc-*) e o que é só deste
import '@/styles/acesso/painel-interativo.css';
import '@/styles/acesso/sumario-cantareira.css';
import '@/styles/acesso/sumario-paraiba.css';
import { Cabecalho } from '@/components/acesso/pecas';
import { idTipoBoletim } from '@/lib/acesso/api';
import { obterSumario, PERMISSAO_SUMARIO_PARAIBA, SALA_SUMARIO_PARAIBA, TIPO_SUMARIO_PARAIBA } from '@/lib/acesso/sumario-paraiba';
import { exigirSala } from '@/lib/auth/acl';
import { dataHoraBr } from '@/lib/boletins-sala/sumario-cantareira-regras';
import { EditorSumario } from '../editor';

export const metadata: Metadata = {
  title: 'Sumário Executivo — Rio Paraíba do Sul',
};

/**
 * Um sumário: o documento, com os dados gravados: não muda com as fontes até o
 * operador pedir Atualizar. No rascunho, tudo é editável; Gerar PDF imprime as
 * folhas em A4.
 */
export default async function SumarioParaiba({ params }: { params: Promise<{ id: string }> }) {
  const sala = await exigirSala(SALA_SUMARIO_PARAIBA, PERMISSAO_SUMARIO_PARAIBA);
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [s, idTipo] = await Promise.all([obterSumario(id, sala.id), idTipoBoletim(sala.id, TIPO_SUMARIO_PARAIBA)]);
  if (!s) notFound();
  const editavel = s.status === 'rascunho';
  const ref = s.referencia.getTime();

  return (
    <>
      <Cabecalho
        titulo={`Sumário Paraíba do Sul — ${dataHoraBr(ref)}`}
        subtitulo={`${editavel ? 'Rascunho' : s.status} · elaborado por ${s.criadoPor ?? '—'} · última alteração ${dataHoraBr(s.atualizadoEm.getTime())}${s.atualizadoPor ? ` (${s.atualizadoPor})` : ''}`}
        trilha={[
          ['Início', '/acesso'],
          [sala.sigla || sala.nome, `/acesso/salas/sala?s=${sala.slug}`],
          ['Boletins', `/acesso/boletins?sala=${sala.id}`],
          ['Sumário Paraíba do Sul', '/acesso/sumario_paraiba'],
          [dataHoraBr(ref), null],
        ]}
        acoes={
          <>
            <Link className="btn btn-outline-secondary" href="/acesso/sumario_paraiba">
              <i className="bi bi-arrow-left me-1" /> Histórico
            </Link>
            <Link className="btn btn-outline-secondary" href={`/acesso/boletins?sala=${sala.id}`}>
              <i className="bi bi-journal-text me-1" /> Boletins da sala
            </Link>
            {idTipo > 0 && (
              <Link className="btn btn-outline-secondary" href={`/acesso/boletins/novo?tipo=${idTipo}`}>
                <i className="bi bi-upload me-1" /> Cadastrar PDF como boletim
              </Link>
            )}
            <a className="btn btn-outline-secondary" href="/boletins/paraiba-do-sul" target="_blank" rel="noopener">
              <i className="bi bi-box-arrow-up-right me-1" /> Publicados no site
            </a>
          </>
        }
      />
      <EditorSumario id={id} referenciaMs={ref} versao={s.atualizadoEm.getTime()} dados={s.dados} edicoes={s.edicoes} editavel={editavel} />
    </>
  );
}
